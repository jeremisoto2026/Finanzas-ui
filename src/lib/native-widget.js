import { Capacitor, registerPlugin } from '@capacitor/core'

// Widget de Android «Dinero disponible». Solo existe en la app de Android.
const BalanceWidget = registerPlugin('BalanceWidget')

const isAndroid = () => Capacitor.getPlatform() === 'android'

/** Texto de la hora de actualización, p. ej. «Actualizado hoy, 18:05». */
export function widgetUpdatedText(date = new Date()) {
  const time = new Intl.DateTimeFormat('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(date)
  return 'Actualizado a las ' + time
}

export async function updateBalanceWidget(amountText) {
  if (!isAndroid() || !amountText) return
  try {
    await BalanceWidget.update({
      amountText: String(amountText).slice(0, 40),
      updatedText: widgetUpdatedText(),
    })
  } catch {
    // Una APK anterior no tiene el widget: no es un error para el usuario.
  }
}

export async function clearBalanceWidget() {
  if (!isAndroid()) return
  try {
    await BalanceWidget.clear()
  } catch {
    // Sin widget instalado no hay nada que borrar.
  }
}
