import { syncRequestBodyFromNative } from './capture-sync-request.js'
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

export async function setNativeAiProcessingConsent(enabled) {
  if (!isFinanzasAndroid()) return
  return registerPlugin('LocalCaptures').setAiProcessingConsent({
    enabled: enabled === true,
  })
}

export async function getNativeNotificationPrivacySettings() {
  if (!isFinanzasAndroid()) return { redactTransferNames: true }
  return LocalCaptures.getNotificationPrivacySettings()
}

export async function setNativeRedactTransferNames(enabled) {
  if (!isFinanzasAndroid()) return
  return LocalCaptures.setRedactTransferNames({ enabled: enabled === true })
}

export async function updateNativeAuthSession(session) {
  if (!isFinanzasAndroid()) return
  if (!session?.access_token || !session?.refresh_token || !session?.user?.id)
    return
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
 * Uploads the local capture queue to the authenticated inbox. The request body is built
 * natively (NotificationSyncPayload.kt) and is identical to the background worker's: redacted
 * notification text only when external-AI consent is enabled, plus the name-masking preference.
 */
export async function syncLocalCaptures() {
  if (!isFinanzasAndroid()) {
    throw new Error(
      'La sincronización de capturas está disponible en Finanzas Android.',
    )
  }

  const body = syncRequestBodyFromNative(await LocalCaptures.getSyncPayload())
  if (!body) return { ok: true, syncedCaptures: 0, syncedEvents: 0 }

  const { data, error } = await supabase.functions.invoke(
    'notification-capture-sync',
    { body },
  )

  if (error) throw error
  if (!data?.ok) {
    throw new Error(data?.error || 'No se pudieron sincronizar las capturas.')
  }
  if (
    Array.isArray(data.registeredExpenses) &&
    data.registeredExpenses.length > 0
  ) {
    await LocalCaptures.showRegisteredExpenses({
      expenses: data.registeredExpenses,
    })
  }
  return data
}

export async function getBankAppAuthorizationState() {
  if (!isFinanzasAndroid()) return { apps: [], authorizedPackages: [] }
  return registerPlugin('BankAppAuthorization').getApps()
}

export async function saveBankAppAuthorizations(packages = []) {
  if (!isFinanzasAndroid()) throw new Error('Disponible en Finanzas Android.')
  return registerPlugin('BankAppAuthorization').setAuthorizedPackages({
    packages,
  })
}

const EMPTY_RELIABILITY = {
  notificationAccess: false,
  batteryUnrestricted: false,
  manufacturer: '',
  knownAutostartScreen: false,
  recoveredCount: 0,
  lastRecoveredAtMillis: 0,
}

export async function getBackgroundReliability() {
  if (!isFinanzasAndroid()) return { ...EMPTY_RELIABILITY }
  return {
    ...EMPTY_RELIABILITY,
    ...(await LocalCaptures.getBackgroundReliability()),
  }
}

export async function requestUnrestrictedBattery() {
  if (!isFinanzasAndroid()) throw new Error('Disponible en Finanzas Android.')
  return LocalCaptures.requestUnrestrictedBattery()
}

export async function openAutostartSettings() {
  if (!isFinanzasAndroid()) throw new Error('Disponible en Finanzas Android.')
  return LocalCaptures.openAutostartSettings()
}

export async function clearRecoveredNotices() {
  if (!isFinanzasAndroid()) return
  return LocalCaptures.clearRecoveredNotices()
}
