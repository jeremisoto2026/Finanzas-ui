const cents = (value) => {
  const amount = Number(value || 0)
  return Number.isFinite(amount)
    ? Math.round((amount + Number.EPSILON) * 100)
    : 0
}
const euros = (value) => Number((value / 100).toFixed(2))
const dateOnly = (value) => String(value || '').slice(0, 10)
const monthOf = (value) => dateOnly(value).slice(0, 7)
const normalizeCategory = (value) =>
  String(value || '')
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

function addMonths(dateValue, count) {
  const [year, month, day] = dateValue.split('-').map(Number)
  const targetIndex = year * 12 + month - 1 + count
  const targetYear = Math.floor(targetIndex / 12)
  const targetMonth = ((targetIndex % 12) + 12) % 12
  const lastDay = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0),
  ).getUTCDate()
  return [
    targetYear,
    String(targetMonth + 1).padStart(2, '0'),
    String(Math.min(day, lastDay)).padStart(2, '0'),
  ].join('-')
}

function addDays(dateValue, count) {
  const date = new Date(dateValue + 'T00:00:00.000Z')
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

function nextDueDate(dateValue, frequency) {
  const normalized = String(frequency || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (['weekly', 'semanal'].includes(normalized)) return addDays(dateValue, 7)
  if (['biweekly', 'quincenal'].includes(normalized))
    return addDays(dateValue, 14)
  if (['monthly', 'mensual', 'mensualidad'].includes(normalized))
    return addMonths(dateValue, 1)
  if (['quarterly', 'trimestral'].includes(normalized))
    return addMonths(dateValue, 3)
  if (['yearly', 'annual', 'anual'].includes(normalized))
    return addMonths(dateValue, 12)
  return null
}

function fixedPaymentOccurrences(payment, month) {
  if (payment.activo === false) return []
  const start = month + '-01'
  const [year, monthNumber] = month.split('-').map(Number)
  const end = new Date(Date.UTC(year, monthNumber, 0))
    .toISOString()
    .slice(0, 10)
  let due = dateOnly(payment.fechaInicio)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return []
  const frequency = String(payment.frecuencia || 'mensual').toLowerCase()
  const recurring = !['personalizado', 'custom'].includes(frequency)
  let guard = 0

  while (due < start && recurring && guard < 600) {
    const next = nextDueDate(due, frequency)
    if (!next || next <= due) return []
    due = next
    guard += 1
  }

  const occurrences = []
  while (due <= end && guard < 1200) {
    const period = monthOf(due)
    const alreadyPaid = (
      Array.isArray(payment.historialPagos) ? payment.historialPagos : []
    ).some((record) => {
      const key = String(record.periodo || '').slice(0, 10)
      return key === due || key === period
    })
    if (due >= start && !alreadyPaid) occurrences.push(payment)
    if (!recurring) break
    const next = nextDueDate(due, frequency)
    if (!next || next <= due) break
    due = next
    guard += 1
  }
  return occurrences
}

/**
 * Forecast only the still-unpaid part of the selected month's planned spending.
 * Posted expenses are already reflected in account balances, so budgets contribute
 * only their remaining amount. Future obligations in a budgeted category are covered
 * by that category's budget instead of being added a second time.
 */
export function calculateMonthForecast({
  budgets = [],
  expenses = [],
  fixedPayments = [],
  installmentPlans = [],
  month,
}) {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) {
    return {
      budgetPlanned: 0,
      budgetSpent: 0,
      budgetRemaining: 0,
      fixedPending: 0,
      installmentPending: 0,
      additionalObligations: 0,
      pendingTotal: 0,
    }
  }

  const monthBudgets = (Array.isArray(budgets) ? budgets : []).filter(
    (item) => item.month === month,
  )
  const monthExpenses = (Array.isArray(expenses) ? expenses : []).filter(
    (item) => monthOf(item.fecha) === month,
  )
  const budgetByCategory = new Map()

  for (const budget of monthBudgets) {
    const key = normalizeCategory(budget.category)
    if (!key) continue
    const current = budgetByCategory.get(key) || { planned: 0, spent: 0 }
    current.planned += Math.max(0, cents(budget.amount))
    budgetByCategory.set(key, current)
  }
  for (const [key, current] of budgetByCategory.entries()) {
    current.spent = monthExpenses
      .filter((expense) => normalizeCategory(expense.categoria) === key)
      .reduce((sum, expense) => sum + Math.max(0, cents(expense.monto)), 0)
  }

  let budgetPlannedCents = 0
  let budgetSpentCents = 0
  let budgetRemainingCents = 0
  for (const item of budgetByCategory.values()) {
    budgetPlannedCents += item.planned
    budgetSpentCents += item.spent
    budgetRemainingCents += Math.max(0, item.planned - item.spent)
  }

  const obligationByCategory = new Map()
  let fixedPendingCents = 0
  for (const payment of Array.isArray(fixedPayments) ? fixedPayments : []) {
    const occurrences = fixedPaymentOccurrences(payment, month)
    if (!occurrences.length) continue
    const amount = Math.max(0, cents(payment.monto)) * occurrences.length
    fixedPendingCents += amount
    const key = normalizeCategory(payment.categoria)
    obligationByCategory.set(key, (obligationByCategory.get(key) || 0) + amount)
  }

  let installmentPendingCents = 0
  for (const plan of Array.isArray(installmentPlans) ? installmentPlans : []) {
    if (plan.activo === false) continue
    for (const installment of Array.isArray(plan.historialCuotas)
      ? plan.historialCuotas
      : []) {
      // A linked ledger transaction means the installment is paid, even if a stale
      // or partially migrated payload has not refreshed its boolean status yet.
      if (
        installment.pagada ||
        installment.transactionId ||
        monthOf(installment.fecha) !== month
      )
        continue
      const amount = Math.max(0, cents(installment.monto))
      installmentPendingCents += amount
      const key = normalizeCategory(plan.categoria)
      obligationByCategory.set(
        key,
        (obligationByCategory.get(key) || 0) + amount,
      )
    }
  }

  // Category-matched obligations are compared with the remaining budget.
  // Unmatched obligations are added separately; no obligation is subtracted twice.
  const categorizedAdditional = [...obligationByCategory.entries()]
    .filter(([category]) => category !== '')
    .reduce((sum, [category, amount]) => {
      const budget = budgetByCategory.get(category)
      const covered = budget ? Math.max(0, budget.planned - budget.spent) : 0
      return sum + Math.max(0, amount - covered)
    }, 0)
  const uncategorizedObligations = obligationByCategory.get('') || 0
  const additionalObligationsCents =
    categorizedAdditional + uncategorizedObligations

  return {
    budgetPlanned: euros(budgetPlannedCents),
    budgetSpent: euros(budgetSpentCents),
    budgetRemaining: euros(budgetRemainingCents),
    fixedPending: euros(fixedPendingCents),
    installmentPending: euros(installmentPendingCents),
    additionalObligations: euros(additionalObligationsCents),
    pendingTotal: euros(budgetRemainingCents + additionalObligationsCents),
  }
}

/**
 * Dinero apartado en reservas y metas activas de cuentas activas, en una moneda.
 * No cambia el saldo de las cuentas: solo se resta del estimado de fin de mes,
 * igual que en «Dinero disponible».
 */
export function sumActiveReservations(reservations = [], currency = 'EUR') {
  const wanted = String(currency || 'EUR').toUpperCase()
  const total = (Array.isArray(reservations) ? reservations : [])
    .filter(
      (reservation) =>
        reservation?.status === 'active' &&
        reservation.accountIsActive !== false &&
        String(reservation.currencyCode || 'EUR')
          .trim()
          .toUpperCase() === wanted,
    )
    .reduce((sum, reservation) => sum + cents(reservation.amount), 0)
  return euros(total)
}
