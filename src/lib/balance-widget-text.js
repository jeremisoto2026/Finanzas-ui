import { fromCents, sumMoneyBy, toCents } from './finance-core.js'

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
