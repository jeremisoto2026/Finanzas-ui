import { fromCents, toCents } from './finance-core.js'
import { merchantKeyFromName } from './merchant-normalizer.js'
import { dayNumber, median } from './text-normalize.js'

const RECENT_DAYS = 30
const HISTORY_DAYS = 180
const DUPLICATE_MIN_CENTS = 500
const MIN_CATEGORY_HISTORY = 5

function prepare(expenses) {
  return (Array.isArray(expenses) ? expenses : [])
    .map((expense) => ({
      ...expense,
      key: merchantKeyFromName(expense?.concepto),
      day: dayNumber(expense?.fecha),
      cents: toCents(expense?.monto || 0),
    }))
    .filter((expense) => expense.day !== null && expense.cents > 0)
}

/**
 * Avisos de gastos que conviene revisar:
 * - «duplicate»: mismo comercio e importe con un día o menos de diferencia.
 * - «unusual»: un gasto muy por encima de lo habitual en su categoría.
 * Son solo avisos; la app no cambia ni anula nada por su cuenta.
 */
export function detectSpendingAnomalies(
  expenses,
  { today, dismissed = [], recentDays = RECENT_DAYS } = {},
) {
  const todayDay = dayNumber(today)
  if (todayDay === null) return []
  const dismissedIds = new Set(dismissed)
  const rows = prepare(expenses).sort((a, b) => a.day - b.day)
  const isRecent = (row) =>
    row.day <= todayDay && todayDay - row.day <= recentDays
  const alerts = []

  const used = new Set()
  for (let i = 0; i < rows.length; i += 1) {
    const first = rows[i]
    if (!isRecent(first) || !first.key || first.cents < DUPLICATE_MIN_CENTS)
      continue
    for (
      let j = i + 1;
      j < rows.length && rows[j].day - first.day <= 1;
      j += 1
    ) {
      const second = rows[j]
      if (
        used.has(second.id) ||
        used.has(first.id) ||
        second.key !== first.key ||
        second.cents !== first.cents ||
        !isRecent(second)
      )
        continue
      const id = 'duplicate:' + [first.id, second.id].sort().join(':')
      used.add(first.id)
      used.add(second.id)
      if (dismissedIds.has(id)) break
      alerts.push({
        id,
        type: 'duplicate',
        concepto: String(second.concepto || '').trim(),
        monto: fromCents(second.cents),
        fecha: String(second.fecha).slice(0, 10),
        expenseIds: [first.id, second.id],
      })
      break
    }
  }

  for (const row of rows) {
    if (!isRecent(row)) continue
    const id = 'unusual:' + row.id
    if (dismissedIds.has(id)) continue
    const category = row.categoria || ''
    const history = rows.filter(
      (other) =>
        other.id !== row.id &&
        (other.categoria || '') === category &&
        other.day < row.day &&
        row.day - other.day <= HISTORY_DAYS,
    )
    if (history.length < MIN_CATEGORY_HISTORY) continue
    const usual = median(history.map((other) => other.cents))
    const highest = Math.max(...history.map((other) => other.cents))
    if (
      row.cents >= usual * 3 &&
      row.cents - usual >= 3000 &&
      row.cents > highest
    ) {
      alerts.push({
        id,
        type: 'unusual',
        concepto: String(row.concepto || '').trim(),
        monto: fromCents(row.cents),
        fecha: String(row.fecha).slice(0, 10),
        categoria: category,
        habitual: fromCents(usual),
        veces: Math.round((row.cents / usual) * 10) / 10,
        expenseIds: [row.id],
      })
    }
  }

  return alerts.sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
}
