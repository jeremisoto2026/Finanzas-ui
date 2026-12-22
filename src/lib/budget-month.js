import { toCents } from './finance-core.js'

const fold = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

/** A partir del 80 % gastado se avisa; por encima del 100 % está excedido. */
export const BUDGET_WARNING_RATIO = 0.8

/** Estado de una categoría: dentro, cerca del límite o pasada. */
export function budgetLevel(plannedCents, spentCents) {
  if (spentCents > plannedCents) return 'over'
  if (plannedCents > 0 && spentCents >= plannedCents * BUDGET_WARNING_RATIO)
    return 'warning'
  return 'ok'
}

/**
 * Presupuestos de un mes con lo gastado en cada categoría, todo en céntimos.
 * Las categorías se comparan sin mayúsculas ni tildes. Se ordenan de más a
 * menos usado para que lo que necesita atención salga primero.
 */
export function budgetMonthStatus({ budgets = [], expenses = [], month }) {
  const spentByCategory = new Map()
  for (const expense of Array.isArray(expenses) ? expenses : []) {
    if (String(expense?.fecha || '').slice(0, 7) !== month) continue
    const key = fold(expense.categoria)
    spentByCategory.set(
      key,
      (spentByCategory.get(key) || 0) + toCents(expense.monto || 0),
    )
  }

  const items = (Array.isArray(budgets) ? budgets : [])
    .filter((item) => item?.month === month)
    .map((item) => {
      const plannedCents = toCents(item.amount || 0)
      const spentCents = spentByCategory.get(fold(item.category)) || 0
      return {
        ...item,
        plannedCents,
        spentCents,
        leftCents: plannedCents - spentCents,
        ratio:
          plannedCents > 0
            ? spentCents / plannedCents
            : spentCents > 0
              ? Infinity
              : 0,
        level: budgetLevel(plannedCents, spentCents),
      }
    })
    .sort(
      (a, b) =>
        b.ratio - a.ratio ||
        String(a.category).localeCompare(String(b.category), 'es'),
    )

  const plannedCents = items.reduce((sum, item) => sum + item.plannedCents, 0)
  const spentCents = items.reduce((sum, item) => sum + item.spentCents, 0)
  return {
    items,
    plannedCents,
    spentCents,
    leftCents: plannedCents - spentCents,
    level: budgetLevel(plannedCents, spentCents),
    overCount: items.filter((item) => item.level === 'over').length,
  }
}

/** Días que quedan del mes (incluido hoy) si es el mes en curso; si no, null. */
export function daysLeftInMonth(month, today = new Date()) {
  const current =
    today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0')
  if (month !== current) return null
  const last = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  return last - today.getDate() + 1
}
