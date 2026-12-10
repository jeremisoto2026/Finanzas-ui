import { Capacitor, registerPlugin } from '@capacitor/core'
import { apiFetch } from '@/lib/api'
import { availableWidgetText } from '@/lib/balance-widget-text'

export { availableWidgetText }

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

let refreshTimer = 0

/**
 * Vuelve a calcular el widget desde el servidor. Se llama tras guardar algo
 * desde cualquier pantalla y al salir de la app; varias llamadas seguidas se
 * juntan en una.
 */
export function refreshBalanceWidget(delay = 1200) {
  if (!isAndroid()) return
  window.clearTimeout(refreshTimer)
  refreshTimer = window.setTimeout(async () => {
    try {
      const [accountsResponse, reservationsResponse] = await Promise.all([
        apiFetch('/api/cuentas', { cache: 'no-store' }),
        apiFetch('/api/compromisos?resource=reservations', {
          cache: 'no-store',
        }),
      ])
      if (!accountsResponse.ok || !reservationsResponse.ok) return
      const [accounts, reservations] = await Promise.all([
        accountsResponse.json(),
        reservationsResponse.json(),
      ])
      if (!Array.isArray(accounts) || !Array.isArray(reservations)) return
      await updateBalanceWidget(availableWidgetText(accounts, reservations))
    } catch {
      // Sin conexión el widget conserva el último importe y su hora.
    }
  }, delay)
}
