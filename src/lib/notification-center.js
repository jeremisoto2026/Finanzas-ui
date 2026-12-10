import { toCents } from './finance-core.js'

/** Días hacia delante en los que un pago fijo o una cuota ya merece aviso. */
export const DUE_SOON_DAYS = 3
/** Porcentaje gastado de un presupuesto a partir del cual se avisa. */
export const BUDGET_WARNING_PERCENT = 80

const fold = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

function dayNumber(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''))
  if (!match) return null
  return Date.UTC(+match[1], +match[2] - 1, +match[3]) / 86_400_000
}

function addDays(value, days) {
  const day = dayNumber(value)
  return new Date((day + days) * 86_400_000).toISOString().slice(0, 10)
}

/** Pagos fijos y cuotas sin pagar, vencidos o que vencen en pocos días. */
export function duePayments(events, today, days = DUE_SOON_DAYS) {
  if (dayNumber(today) === null) return []
  const limit = addDays(today, days)
  return (Array.isArray(events) ? events : [])
    .filter(
      (event) =>
        event.status === 'planned' &&
        (event.type === 'fixed' || event.type === 'installment') &&
        event.date <= limit,
    )
    .map((event) => ({
      ...event,
      overdue: event.date < today,
      dueToday: event.date === today,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Presupuestos del mes que van por encima del umbral. Los importes se suman en
 * céntimos; una categoría con varios presupuestos cuenta como uno.
 */
export function budgetsAtRisk(
  budgets,
  expenses,
  month,
  threshold = BUDGET_WARNING_PERCENT,
) {
  const byCategory = new Map()
  for (const budget of Array.isArray(budgets) ? budgets : []) {
    if (budget?.month !== month) continue
    const key = fold(budget.category)
    if (!key) continue
    const current = byCategory.get(key) || {
      category: budget.category,
      plannedCents: 0,
      spentCents: 0,
    }
    current.plannedCents += Math.max(0, toCents(budget.amount))
    byCategory.set(key, current)
  }
  for (const expense of Array.isArray(expenses) ? expenses : []) {
    if (String(expense?.fecha || '').slice(0, 7) !== month) continue
    const current = byCategory.get(fold(expense.categoria))
    if (current) current.spentCents += Math.max(0, toCents(expense.monto))
  }
  return [...byCategory.values()]
    .filter((item) => item.plannedCents > 0)
    .map((item) => ({
      ...item,
      percent: Math.floor((item.spentCents * 100) / item.plannedCents),
    }))
    .filter((item) => item.percent >= threshold)
    .sort((a, b) => b.percent - a.percent)
}

/**
 * Clave con la que se descarta el aviso de un presupuesto. Incluye el mes y el
 * nivel: descartar «al 80 %» no oculta el aviso de «superado», y al cambiar de
 * mes la clave cambia sola.
 */
export function budgetDismissKey(budget, month) {
  const level = budget.percent >= 100 ? 'superado' : 'cerca'
  return `presupuesto:${month}:${fold(budget.category)}:${level}`
}

/**
 * Junta en una lista todo lo que pide atención: movimientos del banco por
 * revisar, pagos vencidos o cercanos, presupuestos al límite y gastos raros.
 * El orden va de lo más urgente a lo menos.
 */
export function buildNotificationItems({
  today,
  pendingCount = 0,
  paymentEvents = [],
  budgets = [],
  expenses = [],
  anomalies = [],
  dismissedBudgets = [],
}) {
  const items = []
  const pending = Math.max(0, Number(pendingCount) || 0)
  if (pending > 0) {
    items.push({
      id: 'pending',
      kind: 'pending',
      tone: 'warning',
      count: pending,
      target: 'Movimientos pendientes',
    })
  }

  const payments = duePayments(paymentEvents, today)
  for (const payment of payments.filter((item) => item.overdue)) {
    items.push({ id: payment.id, kind: 'payment', tone: 'danger', payment })
  }

  const month = String(today).slice(0, 7)
  const hidden = new Set(
    Array.isArray(dismissedBudgets) ? dismissedBudgets : [],
  )
  const risky = budgetsAtRisk(budgets, expenses, month)
    .map((budget) => ({ budget, dismissKey: budgetDismissKey(budget, month) }))
    .filter((item) => !hidden.has(item.dismissKey))
  for (const { budget, dismissKey } of risky.filter(
    (item) => item.budget.percent >= 100,
  )) {
    items.push({
      id: 'budget-' + fold(budget.category),
      kind: 'budget',
      tone: 'danger',
      budget,
      dismissKey,
    })
  }

  for (const payment of payments.filter((item) => !item.overdue)) {
    items.push({ id: payment.id, kind: 'payment', tone: 'warning', payment })
  }

  for (const { budget, dismissKey } of risky.filter(
    (item) => item.budget.percent < 100,
  )) {
    items.push({
      id: 'budget-' + fold(budget.category),
      kind: 'budget',
      tone: 'warning',
      budget,
      dismissKey,
    })
  }

  for (const anomaly of Array.isArray(anomalies) ? anomalies : []) {
    items.push({
      id: 'anomaly-' + anomaly.id,
      kind: 'anomaly',
      tone: 'info',
      anomaly,
    })
  }
  return items
}

/** Número del globo de la campana: cada movimiento pendiente cuenta uno. */
export function notificationBadgeCount(items) {
  return (Array.isArray(items) ? items : []).reduce(
    (total, item) => total + (item.kind === 'pending' ? item.count : 1),
    0,
  )
}
