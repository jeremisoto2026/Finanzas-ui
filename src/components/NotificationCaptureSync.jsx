import { useCallback, useEffect, useRef } from 'react'
import {
  getLocalCaptureState,
  isFinanzasAndroid,
  listenForCaptureChanges,
  syncLocalCaptures,
  updateNativeAuthSession,
  clearNativeAuthSession,
  setNativeAiProcessingConsent,
} from '@/lib/native-captures'
import { supabase } from '@/lib/supabase'

/**
 * Foreground fallback. Native WorkManager handles the same sync while the
 * WebView is closed; the server posts a gasto only after account/category checks.
 */
export default function NotificationCaptureSync() {
  const running = useRef(false)
  const rerun = useRef(false)
  const lastSyncedSignature = useRef('')

  const syncLatest = useCallback(async () => {
    if (!isFinanzasAndroid()) return
    if (running.current) {
      rerun.current = true
      return
    }

    running.current = true
    try {
      do {
        rerun.current = false
        const state = await getLocalCaptureState()
        const captures = Array.isArray(state?.captures) ? state.captures : []
        // Possible incomes travel in the same sync, so they count as pending work too.
        const incomeCandidates = Array.isArray(state?.incomeCandidates)
          ? state.incomeCandidates
          : []
        if (
          !state?.permissionEnabled ||
          (captures.length === 0 && incomeCandidates.length === 0)
        ) {
          lastSyncedSignature.current = ''
          continue
        }

        const signature = [
          ...captures.map((item) =>
            [
              item.id,
              item.amountCents,
              item.occurredAtMillis,
              (item.sources || []).slice().sort().join(','),
              item.isPaired ? 'paired' : 'single',
            ].join(':'),
          ),
          ...incomeCandidates.map((item) =>
            ['income', item.id, item.amountCents, item.occurredAtMillis].join(
              ':',
            ),
          ),
        ]
          .sort()
          .join('|')

        if (!signature || signature === lastSyncedSignature.current) continue

        await syncLocalCaptures()
        lastSyncedSignature.current = signature
        // Counters and the review inbox read the server; refresh them only once
        // the new movements have actually arrived there.
        window.dispatchEvent(new Event('finanzas:attention-refresh'))
      } while (rerun.current)
    } catch (error) {
      // Keep the encrypted local queue untouched. The next foreground or
      // notification event retries synchronization with the signed-in session.
      console.warn(
        'Sincronización de capturas pendiente:',
        error?.message || error,
      )
    } finally {
      running.current = false
    }
  }, [])

  useEffect(() => {
    if (!isFinanzasAndroid()) return undefined

    let active = true
    let listenerHandle = null
    // The phone keeps its own copy of the AI consent for background syncs. Refresh it
    // from the account on every start, so a consent given before an update still counts.
    const syncAiConsentMirror = async (session) => {
      try {
        if (!session?.user?.id) {
          await setNativeAiProcessingConsent(false)
          return
        }
        const { data, error } = await supabase
          .from('profiles')
          .select('ai_processing_consent')
          .eq('id', session.user.id)
          .maybeSingle()
        if (error) throw error
        await setNativeAiProcessingConsent(data?.ai_processing_consent === true)
      } catch (error) {
        console.warn(
          'No se pudo actualizar el consentimiento de IA en el móvil:',
          error?.message || error,
        )
      }
    }
    const syncNativeSession = async (session) => {
      try {
        if (session) await updateNativeAuthSession(session)
        else await clearNativeAuthSession()
      } catch (error) {
        console.warn(
          'No se pudo mantener la sesión nativa cifrada:',
          error?.message || error,
        )
      }
      await syncAiConsentMirror(session)
    }
    const refresh = () => {
      if (active) void syncLatest()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh()
    }

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) throw error
        if (active) void syncNativeSession(data?.session || null)
      })
      .catch((error) => {
        console.warn(
          'No se pudo recuperar la sesión para la sincronización en segundo plano:',
          error?.message || error,
        )
      })
    const { data: authState } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        void syncNativeSession(session || null)
        if (session) refresh()
      },
    )

    refresh()
    listenForCaptureChanges(refresh)
      .then((handle) => {
        if (active) listenerHandle = handle
        else handle.remove()
      })
      .catch(() => {})

    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      authState.subscription.unsubscribe()
      listenerHandle?.remove()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [syncLatest])

  return null
}
