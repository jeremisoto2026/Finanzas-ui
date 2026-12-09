import { Capacitor, registerPlugin } from '@capacitor/core'
import { queryClient } from '@/lib/query-client'
import { clearBalanceWidget } from '@/lib/native-widget'
import { getBrowserPushSubscription } from '@/lib/web-push-setup'

const LocalCaptures = registerPlugin('LocalCaptures')

/** Browser storage keys that hold data of the signed-in person and are not scoped by user. */
export const ACCOUNT_LOCAL_STORAGE_KEYS = [
  'finanzas-ui:merchant-rules:v1',
  'finanzas-ui:merchant-lookups:v1',
]

/**
 * Removes every copy of the previous account's data kept on this device once the session
 * has ended, so the next person who signs in on the same browser or phone never sees it.
 * With wipeCaptures (account deletion) the bank notices waiting on the phone are erased too.
 */
export async function clearDeviceStateAfterSignOut({
  wipeCaptures = false,
} = {}) {
  queryClient.clear()

  if (typeof window !== 'undefined') {
    for (const key of ACCOUNT_LOCAL_STORAGE_KEYS) {
      try {
        window.localStorage.removeItem(key)
      } catch {
        // Storage can be unavailable in private windows; nothing to clear then.
      }
    }
  }

  if (Capacitor.getPlatform() === 'android') {
    await clearBalanceWidget().catch(() => {})
    await LocalCaptures.clearAuthSession().catch(() => {})
    if (wipeCaptures) await LocalCaptures.clearCaptures().catch(() => {})
    return
  }

  // After an account deletion the server already removed the subscription rows; only the
  // browser side remains.
  if (wipeCaptures) {
    const subscription = await getBrowserPushSubscription().catch(() => null)
    await subscription?.unsubscribe().catch(() => {})
  }
}
