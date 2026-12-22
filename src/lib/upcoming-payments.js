import { addDaysClamped, toCents } from './finance-core.js'

const DAY_MS = 24 * 60 * 60 * 1000

/** Días entre dos fechas AAAA-MM-DD (negativo si ya pasó). */
export function daysBetween(from, to) {
  const a = Date.UTC(
    ...String(from)
      .split('-')
      .map((n, i) => Number(n) - (i === 1 ? 1 : 0)),
  )
  const b = Date.UTC(
    ...String(to)
      .split('-')
      .map((n, i) => Number(n) - (i === 1 ? 1 : 0)),
  )
  return Math.round((b - a) / DAY_MS)
}

/** «Hoy», «Mañana», «En 5 días», «Hace 3 días». */
export function describeDueDate(days) {
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Mañana'
  if (days === -1) return 'Ayer'
  if (days < 0) return 'Hace ' + -days + ' días'
  return 'En ' + days + ' días'
}

/**
 * Pagos de los próximos días: pagos fijos activos sin pagar este periodo y la
 * siguiente cuota de cada compra activa. Lo vencido sale primero. Importes en
 * céntimos.
 */
export function buildUpcomingPayments({
  pagosFijos = [],
  comprasCuotas = [],
  today,
  days = 30,
}) {
  const limit = addDaysClamped(today, days)
  const items = []

  for (const pago of Array.isArray(pagosFijos) ? pagosFijos : []) {
    const date = String(pago?.fechaInicio || '').slice(0, 10)
    if (!pago?.activo || !date || pago.pagadoPeriodo || pago.periodoBloqueado)
      continue
    if (date > limit) continue
    items.push({
      key: 'fijo-' + pago.id,
      kind: 'fixed',
      name: pago.nombre,
      detail: pago.montoVariable ? 'Pago fijo · aprox.' : 'Pago fijo',
      date,
      amountCents: toCents(pago.monto || 0),
      pago,
    })
  }

  for (const compra of Array.isArray(comprasCuotas) ? comprasCuotas : []) {
    if (!compra?.activo) continue
    const cuotas = (compra.historialCuotas || [])
      .slice()
      .sort((a, b) => a.numero - b.numero)
    const pendientes = cuotas.filter((cuota) => !cuota.pagada)
    const proxima = pendientes[0]
    const date = String(proxima?.fecha || '').slice(0, 10)
    if (!proxima || !date || date > limit) continue
    const vencidas = pendientes.filter(
      (cuota) => cuota.fecha && cuota.fecha < today,
    ).length
    items.push({
      key: 'cuota-' + compra.id,
      kind: 'installment',
      name: compra.concepto,
      detail:
        'Cuota ' +
        proxima.numero +
        ' de ' +
        (compra.cuotasTotales || cuotas.length) +
        (vencidas > 1 ? ' · ' + vencidas + ' vencidas' : ''),
      date,
      amountCents: toCents(proxima.monto || 0),
      compra,
      cuota: proxima,
    })
  }

  for (const item of items) {
    item.daysUntil = daysBetween(today, item.date)
    item.overdue = item.daysUntil < 0
  }
  items.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      String(a.name).localeCompare(String(b.name), 'es'),
  )

  return {
    items,
    totalCents: items.reduce((sum, item) => sum + item.amountCents, 0),
    overdueCents: items
      .filter((item) => item.overdue)
      .reduce((sum, item) => sum + item.amountCents, 0),
    overdueCount: items.filter((item) => item.overdue).length,
  }
}
