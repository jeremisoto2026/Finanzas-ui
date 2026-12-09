import { Capacitor } from '@capacitor/core'

/**
 * Respuesta táctil y avisos breves de confirmación.
 *
 * - `haptic()` solo vibra en la APK (Capacitor nativo); en la web no hace nada.
 * - `notifySuccess()` publica un aviso que pinta `FeedbackToaster`.
 */

const FEEDBACK_EVENT = 'finanzas:feedback'

let hapticsModule = null
const loadHaptics = () => {
  if (!hapticsModule) {
    hapticsModule = import('@capacitor/haptics').catch(() => null)
  }
  return hapticsModule
}

const isNative = () => {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

/**
 * @param {'light' | 'medium' | 'selection' | 'success' | 'warning' | 'error'} kind
 */
export async function haptic(kind = 'light') {
  if (!isNative()) return
  const mod = await loadHaptics()
  if (!mod) return
  const { Haptics, ImpactStyle, NotificationType } = mod
  try {
    if (kind === 'selection') await Haptics.selectionChanged()
    else if (kind === 'success')
      await Haptics.notification({ type: NotificationType.Success })
    else if (kind === 'warning')
      await Haptics.notification({ type: NotificationType.Warning })
    else if (kind === 'error')
      await Haptics.notification({ type: NotificationType.Error })
    else
      await Haptics.impact({
        style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light,
      })
  } catch {
    // La vibración es un extra: si el dispositivo no la admite, se ignora.
  }
}

/** Aviso breve de éxito con vibración de confirmación. */
export function notifySuccess(message) {
  haptic('success')
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(FEEDBACK_EVENT, { detail: { message, tone: 'success' } }),
  )
}

/** Aviso breve de error para fallos que ya no tienen formulario abierto. */
export function notifyFailure(message) {
  haptic('error')
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(FEEDBACK_EVENT, {
      detail: { message, tone: 'error', duration: 4500 },
    }),
  )
}

/** Vibración de error; el mensaje lo sigue mostrando cada formulario. */
export function notifyError() {
  haptic('error')
}

export function subscribeFeedback(listener) {
  if (typeof window === 'undefined') return () => {}
  const handler = (event) => listener(event.detail)
  window.addEventListener(FEEDBACK_EVENT, handler)
  return () => window.removeEventListener(FEEDBACK_EVENT, handler)
}

const CELEBRATE_EVENT = 'finanzas:celebrate'

/**
 * Momentos que pasan pocas veces (meta conseguida, deuda saldada): confeti
 * breve, aviso y vibración. No usar para acciones del día a día.
 */
export function celebrate(message) {
  notifySuccess(message)
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(CELEBRATE_EVENT))
}

export function subscribeCelebrations(listener) {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(CELEBRATE_EVENT, listener)
  return () => window.removeEventListener(CELEBRATE_EVENT, listener)
}
