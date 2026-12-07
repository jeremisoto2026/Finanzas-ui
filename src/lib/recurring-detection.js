import { addMonthsClamped, fromCents, toCents } from './finance-core.js'
import { merchantKeyFromName } from './merchant-normalizer.js'
import { dateFromDayNumber, dayNumber, median } from './text-normalize.js'

/** Intervalos que reconocemos como periodicidad, en días. */
const FREQUENCIES = [
  { frecuencia: 'semanal', days: 7, tolerance: 2, minOccurrences: 4 },
  { frecuencia: 'quincenal', days: 14, tolerance: 3, minOccurrences: 4 },
  { frecuencia: 'mensual', days: 30, tolerance: 5, minOccurrences: 3 },
  { frecuencia: 'trimestral', days: 91, tolerance: 10, minOccurrences: 3 },
  { frecuencia: 'anual', days: 365, tolerance: 15, minOccurrences: 2 },
]

const MONTHS_BY_FREQUENCY = { mensual: 1, trimestral: 3, anual: 12 }
const AMOUNT_TOLERANCE = 0.15
const MAX_HISTORY = 6

function tokens(key) {
  return String(key || '')
    .split('-')
    .filter((token) => token.length >= 4)
}

function sameMerchant(keyA, keyB) {
  if (!keyA || !keyB) return false
  if (keyA === keyB) return true
  const other = new Set(tokens(keyB))
  return tokens(keyA).some((token) => other.has(token))
}

function isCoveredByExisting(candidate, existing) {
  return existing.some((item) => {
    const key = merchantKeyFromName(item.nombre || item.concepto || '')
    if (sameMerchant(candidate.key, key)) return true
    // Con otro nombre (p. ej. «Gimnasio» frente a «BASIC FIT»), mismo importe y periodicidad.
    const cents = toCents(item.monto || 0)
    return (
      item.frecuencia === candidate.frecuencia &&
      cents > 0 &&
      Math.abs(cents - candidate.amountCents) <= candidate.amountCents * 0.02
    )
  })
}

function nextDate(lastDate, frequency) {
  const months = MONTHS_BY_FREQUENCY[frequency.frecuencia]
  if (months) return addMonthsClamped(lastDate, months)
  return dateFromDayNumber(dayNumber(lastDate) + frequency.days)
}

/**
 * Busca cargos que se repiten con la misma periodicidad e importe parecido y
 * que todavía no están dados de alta como pago fijo (ni como compra a cuotas).
 * Solo propone: crear el pago fijo siempre lo confirma el usuario.
 */
export function detectRecurringCharges(
  expenses,
  { existing = [], today, dismissed = [] } = {},
) {
  const todayDay = dayNumber(today)
  if (todayDay === null) return []
  const dismissedKeys = new Set(dismissed)
  const groups = new Map()

  for (const expense of Array.isArray(expenses) ? expenses : []) {
    const key = merchantKeyFromName(expense?.concepto)
    const day = dayNumber(expense?.fecha)
    const cents = toCents(expense?.monto || 0)
    if (!key || day === null || cents <= 0 || day > todayDay) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push({ ...expense, day, cents })
  }

  const results = []
  for (const [key, rows] of groups) {
    if (dismissedKeys.has(key)) continue
    // Un cargo por día: dos compras el mismo día no marcan periodicidad.
    const byDay = new Map()
    for (const row of rows.sort((a, b) => a.day - b.day))
      byDay.set(row.day, row)
    const history = [...byDay.values()].slice(-MAX_HISTORY)
    if (history.length < 2) continue

    const intervals = history
      .slice(1)
      .map((row, index) => row.day - history[index].day)
    const typical = median(intervals)
    const frequency = FREQUENCIES.find(
      (item) => Math.abs(typical - item.days) <= item.tolerance,
    )
    if (!frequency || history.length < frequency.minOccurrences) continue
    const regular = intervals.filter(
      (interval) => Math.abs(interval - frequency.days) <= frequency.tolerance,
    )
    if (regular.length < Math.ceil(intervals.length * 0.75)) continue

    const amountCents = median(history.map((row) => row.cents))
    const similar = history.filter(
      (row) =>
        Math.abs(row.cents - amountCents) <= amountCents * AMOUNT_TOLERANCE,
    )
    if (similar.length < Math.ceil(history.length * 0.8)) continue

    const last = history[history.length - 1]
    // Si hace mucho del último cargo, probablemente ya no está activo.
    if (todayDay - last.day > frequency.days * 1.6 + 5) continue

    const candidate = {
      key,
      nombre: String(last.concepto || '').trim(),
      amountCents,
      monto: fromCents(amountCents),
      frecuencia: frequency.frecuencia,
      ocurrencias: history.length,
      ultimaFecha: last.fecha.slice(0, 10),
      proximaFecha: nextDate(last.fecha.slice(0, 10), frequency),
      categoria: last.categoria || '',
      cuentaId: last.cuentaId || null,
      metodo: last.metodo || '',
    }
    if (isCoveredByExisting(candidate, existing)) continue
    results.push(candidate)
  }

  return results.sort((a, b) => b.amountCents - a.amountCents)
}
