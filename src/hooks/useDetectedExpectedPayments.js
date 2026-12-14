import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  groupRemoteEvents,
  resolveDetectedAccountId,
} from '@/lib/capture-review-utils'
import {
  expectedPaymentItems,
  loadExpectedObligations,
  madridDateKey,
  matchExpectedPayments,
} from '@/lib/expected-payments'
import { useDismissedIds } from '@/hooks/useDismissedIds'

/**
 * Pagos fijos y cuotas cuyo cargo ya llegó en un aviso del banco que sigue en
 * Revisar. Devuelve un mapa con la clave del evento del calendario
 * («fixed:<id>:<periodo>» o «installment:<id>») y los datos del cargo.
 */
export function useDetectedExpectedPayments() {
  const [detected, setDetected] = useState({})
  const [rejectedIds] = useDismissedIds('finanzas:pagos-esperados-no-son')

  const load = useCallback(async () => {
    try {
      const [eventsResult, accountsResult, mappingsResult, obligations] =
        await Promise.all([
          supabase
            .from('notification_capture_events')
            .select(
              'id, source_app, source_label, pair_key, notification_title, parsed_merchant, parsed_amount, currency_code, account_id, occurred_at, status',
            )
            .in('status', ['paired', 'needs_review'])
            .limit(200),
          supabase.from('accounts').select('id').eq('is_active', true),
          supabase
            .from('account_notification_sources')
            .select('source_app, source_label, account_id, is_active')
            .eq('is_active', true),
          loadExpectedObligations(supabase),
        ])
      if (eventsResult.error || accountsResult.error || mappingsResult.error)
        throw new Error('No se pudieron leer los avisos pendientes.')
      const accounts = accountsResult.data || []
      const mappings = mappingsResult.data || []
      const labels = {}
      for (const row of [...mappings, ...(eventsResult.data || [])]) {
        if (row.source_app && row.source_label)
          labels[row.source_app] = row.source_label
      }
      const reviewItems = groupRemoteEvents(eventsResult.data || []).filter(
        (item) => !rejectedIds.includes(item.id),
      )
      const matches = matchExpectedPayments(
        expectedPaymentItems(reviewItems, (item) =>
          resolveDetectedAccountId({
            detectedAccountId: item.accountId,
            sources: item.sources,
            accountMappings: mappings,
            accounts,
          }),
        ),
        obligations,
      )
      const byItem = new Map(reviewItems.map((item) => [item.id, item]))
      const next = {}
      for (const match of matches) {
        const item = byItem.get(match.itemId)
        if (!item) continue
        const key =
          match.kind === 'installment'
            ? 'installment:' + match.installmentId
            : 'fixed:' + match.fixedPaymentId + ':' + match.periodKey
        next[key] = {
          merchant: item.merchant,
          occurredOn: madridDateKey(item.occurredAt),
          source: (item.sources || [])
            .map((source) => labels[source] || source)
            .join(' + '),
        }
      }
      setDetected(next)
    } catch {
      // Sin esta información el calendario funciona igual que antes.
      setDetected({})
    }
  }, [rejectedIds])

  useEffect(() => {
    void load()
    const onRefresh = () => void load()
    window.addEventListener('finanzas:attention-refresh', onRefresh)
    window.addEventListener('finanzas:pending-movements-changed', onRefresh)
    return () => {
      window.removeEventListener('finanzas:attention-refresh', onRefresh)
      window.removeEventListener(
        'finanzas:pending-movements-changed',
        onRefresh,
      )
    }
  }, [load])

  return { detected, reload: load }
}

/** Clave con la que se busca un evento del calendario en `detected`. */
export function detectedKeyForEvent(event) {
  if (event?.type === 'installment' && event.installmentId)
    return 'installment:' + event.installmentId
  if (event?.type === 'fixed' && event.fixedPaymentId && event.periodKey)
    return 'fixed:' + event.fixedPaymentId + ':' + event.periodKey
  return null
}
