import { Capacitor, registerPlugin } from '@capacitor/core'
import { supabase } from '@/lib/supabase'

const LocalCaptures = registerPlugin('LocalCaptures')

export const isFinanzasAndroid = () => Capacitor.getPlatform() === 'android'

export async function getLocalCaptureState() {
  if (!isFinanzasAndroid()) {
    return {
      available: false,
      permissionEnabled: false,
      captures: [],
      incomeCandidates: [],
      syncEnabled: false,
    }
  }

  return LocalCaptures.getCaptureState()
}

export async function updateNativeAuthSession(session) {
  if (!isFinanzasAndroid()) return
  if (!session?.access_token || !session?.refresh_token || !session?.user?.id) return
  return LocalCaptures.updateAuthSession({
    userId: session.user.id,
    email: session.user.email || '',
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAtMillis: Number(session.expires_at || 0) * 1000,
  })
}

export async function clearNativeAuthSession() {
  if (!isFinanzasAndroid()) return
  return LocalCaptures.clearAuthSession()
}

export async function openNotificationAccessSettings() {
  if (!isFinanzasAndroid()) {
    throw new Error('Esta función está disponible en la aplicación Android.')
  }
  return LocalCaptures.openNotificationSettings()
}

export async function openAppNotificationSettings() {
  if (!isFinanzasAndroid()) {
    throw new Error('Esta función está disponible en la aplicación Android.')
  }
  return LocalCaptures.openAppNotificationSettings()
}

export async function consumePendingNotificationNavigation() {
  if (!isFinanzasAndroid()) return null
  const result = await LocalCaptures.consumePendingNavigation()
  return result?.navigation || null
}

export async function clearLocalCaptures() {
  if (!isFinanzasAndroid()) {
    throw new Error('Esta función está disponible en la aplicación Android.')
  }
  return LocalCaptures.clearCaptures()
}

export function listenForCaptureChanges(callback) {
  if (!isFinanzasAndroid()) return Promise.resolve({ remove: async () => {} })
  return LocalCaptures.addListener('capturesChanged', callback)
}


/**
 * Reads the Android preference controlling masking of clearly identified
 * Bizum/transfer counterpart names. The default is true in native storage.
 */
export async function getNotificationRedactionSettings() {
  if (!isFinanzasAndroid()) return { available: false, redactPeople: true }
  return { available: true, ...(await LocalCaptures.getNotificationRedactionSettings()) }
}

export async function setNotificationRedactionSettings(redactPeople) {
  if (!isFinanzasAndroid()) throw new Error('Disponible en Finanzas Android.')
  return LocalCaptures.setNotificationRedactionSettings({ redactPeople: redactPeople === true })
}

/**
 * Uploads parsed captures to the authenticated inbox. The foreground bridge
 * intentionally has no access to the encrypted raw notification text; the
 * Android worker includes redacted text only after checking explicit AI consent.
 */

export async function syncLocalCaptures(captures = [], incomeCandidates = []) {
  if (!isFinanzasAndroid()) {
    throw new Error('La sincronización de capturas está disponible en Finanzas Android.')
  }

  if (!Array.isArray(captures) || !Array.isArray(incomeCandidates) || (captures.length === 0 && incomeCandidates.length === 0)) {
    return { ok: true, syncedCaptures: 0, syncedEvents: 0 }
  }

  const redactionSettings = await getNotificationRedactionSettings().catch(() => ({ redactPeople: true }))
  const normalizedCaptures = captures.map((capture) => ({
    ...capture,
    // Keep human-readable sources for the UI, but send package-backed source
    // records to the Edge Function so future banks are not reduced to labels.
    sources: Array.isArray(capture.sourceDetails) && capture.sourceDetails.length
      ? capture.sourceDetails
      : capture.sources,
  }))

  const { data, error } = await supabase.functions.invoke('notification-capture-sync', {
    body: {
      captures: normalizedCaptures,
      incomeCandidates,
      redactPersonNames: redactionSettings.redactPeople !== false,
    },
  })

  if (error) throw error
  if (!data?.ok) {
    throw new Error(data?.error || 'No se pudieron sincronizar las capturas.')
  }
  if (Array.isArray(data.registeredExpenses) && data.registeredExpenses.length > 0) {
    await LocalCaptures.showRegisteredExpenses({ expenses: data.registeredExpenses })
  }
  return data
}


export async function getBankAppAuthorizationState() {
  if (!isFinanzasAndroid()) return { apps: [], authorizedPackages: [] }
  return registerPlugin('BankAppAuthorization').getApps()
}

export async function saveBankAppAuthorizations(packages = []) {
  if (!isFinanzasAndroid()) throw new Error('Disponible en Finanzas Android.')
  return registerPlugin('BankAppAuthorization').setAuthorizedPackages({ packages })
}
