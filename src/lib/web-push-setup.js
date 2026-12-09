import { supabase } from '@/lib/supabase'

export function supportsWebPush() {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  )
}

export function readWebPushPermission() {
  return typeof window !== 'undefined' && 'Notification' in window
    ? Notification.permission
    : 'unsupported'
}

function decodeVapidKey(value) {
  const normalized = String(value || '')
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const padded = normalized.padEnd(
    normalized.length + ((4 - (normalized.length % 4)) % 4),
    '=',
  )
  const raw = window.atob(padded)
  return Uint8Array.from(raw, (character) => character.charCodeAt(0))
}

/**
 * Explains in Spanish why the browser refused a push subscription. Browsers report
 * these failures in English ("Registration failed - push service error").
 */
export function describePushSubscribeError(error) {
  const name = error?.name || ''
  const text = String(error?.message || '').toLowerCase()
  if (name === 'NotAllowedError')
    return 'El navegador no permite los avisos de Finanzas. Cambia el permiso de notificaciones en los ajustes del sitio.'
  if (name === 'InvalidStateError' || text.includes('applicationserverkey'))
    return 'Este navegador ya tenía una suscripción antigua. Borra los datos del sitio de Finanzas y vuelve a activar los avisos.'
  if (name === 'AbortError' || text.includes('push service'))
    return 'El servicio de avisos de tu navegador rechazó la activación. Si usas Brave, activa «Usar servicios de Google para mensajería push» en brave://settings/privacy y vuelve a intentarlo. Las ventanas de incógnito tampoco admiten avisos.'
  return 'No se pudieron activar los avisos en este navegador. Prueba con Chrome o Edge actualizado.'
}

/** Must be called directly from a user click because browsers restrict permission prompts. */
export async function enableBrowserPush(userId) {
  if (!userId) throw new Error('Inicia sesión para activar las notificaciones.')
  if (!supportsWebPush())
    throw new Error(
      'Este navegador no admite notificaciones push. Prueba con Chrome o Edge actualizado.',
    )

  const publicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY
  if (!publicKey)
    throw new Error(
      'La clave pública de notificaciones no está configurada en este entorno.',
    )

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission()
  if (permission !== 'granted') return { permission, subscription: null }

  const registration = await navigator.serviceWorker.register('/sw.js', {
    scope: '/',
  })
  await navigator.serviceWorker.ready

  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(publicKey),
      })
    } catch (subscribeError) {
      throw new Error(describePushSubscribeError(subscribeError), {
        cause: subscribeError,
      })
    }
  }

  let { error } = await saveBrowserSubscription(userId, subscription)

  // The endpoint is unique across all users. If a previous account on this browser still
  // owns it (row-level security blocks the update), drop the old browser subscription and
  // create a new one so the reminders of that account stop arriving here.
  if (error && isOwnedByAnotherAccount(error)) {
    await subscription.unsubscribe().catch(() => {})
    try {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(publicKey),
      })
    } catch (subscribeError) {
      throw new Error(describePushSubscribeError(subscribeError), {
        cause: subscribeError,
      })
    }
    ;({ error } = await saveBrowserSubscription(userId, subscription))
  }

  if (error) throw error
  return { permission, subscription }
}

function isOwnedByAnotherAccount(error) {
  return (
    error?.code === '42501' ||
    /row-level security/i.test(String(error?.message || ''))
  )
}

function saveBrowserSubscription(userId, subscription) {
  const keys = subscription.toJSON().keys || {}
  if (!keys.p256dh || !keys.auth)
    throw new Error(
      'El navegador no devolvió las claves necesarias para activar los avisos.',
    )
  return supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      device_label: 'Navegador web',
      expiration_time: subscription.expirationTime
        ? new Date(subscription.expirationTime).toISOString()
        : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' },
  )
}

/**
 * Called before signing out on the web: removes this browser's push subscription so the
 * reminders of the account that leaves stop arriving on a shared browser.
 */
export async function revokeBrowserPush() {
  if (!supportsWebPush()) return
  const subscription = await getBrowserPushSubscription()
  if (!subscription) return
  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', subscription.endpoint)
  if (error)
    console.warn(
      'No se pudo retirar la suscripción de avisos al cerrar sesión:',
      error.message,
    )
  await subscription.unsubscribe().catch(() => {})
}

export async function getBrowserPushSubscription() {
  if (!supportsWebPush()) return null
  const registration = await navigator.serviceWorker.getRegistration('/')
  return registration?.pushManager.getSubscription() || null
}
