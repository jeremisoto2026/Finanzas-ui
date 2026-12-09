import { Capacitor, registerPlugin } from '@capacitor/core'
import { apiFetch } from '@/lib/api'
import { fromCents, sumMoneyBy, toCents } from '@/lib/finance-core'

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

const currencyOf = (row) =>
  String(row.currencyCode || 'EUR')
    .trim()
    .toUpperCase()

/**
 * Texto del widget: dinero disponible en la moneda principal (el euro si lo
 * hay). Mismo cálculo que la tarjeta «Dinero disponible» de Inicio: saldo de
 * las cuentas activas menos las reservas activas, en céntimos.
 */
export function availableWidgetText(accounts, reservations) {
  const active = accounts.filter((account) => account.isActive !== false)
  const totals = sumMoneyBy(active, currencyOf, (row) => row.balance || 0)
  const reserved = sumMoneyBy(
    reservations.filter(
      (row) => row.status === 'active' && row.accountIsActive !== false,
    ),
    currencyOf,
    (row) => row.amount || 0,
  )
  const currencies = Object.keys(totals).sort((a, b) =>
    a === 'EUR' ? -1 : b === 'EUR' ? 1 : a.localeCompare(b),
  )
  const main = currencies[0]
  if (!main) return ''
  const available = fromCents(
    toCents(totals[main] || 0) - toCents(reserved[main] || 0),
  )
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: main,
  }).format(Number(available || 0))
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
