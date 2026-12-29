// «¿Me lo puedo permitir?»: calcula cuánto dinero queda libre de verdad hasta
// la próxima nómina (o hasta fin de mes) y cómo afectaría una compra.
// Todo se calcula en céntimos enteros. Es una estimación con los datos del
// usuario; no recomienda productos ni inversiones.
import { buildCalendarEvents } from './calendar-events.js'
import { toCents } from './finance-core.js'

const DAY_MS = 24 * 60 * 60 * 1000
const OVERDUE_LOOKBACK_DAYS = 45
const SPENDING_WINDOW_DAYS = 90
const MIN_SPENDING_SPAN_DAYS = 14
const MIN_MARGIN_CENTS = 10000
const MARGIN_SHARE = 0.2
export const INSTALLMENT_CHOICES = [3, 6, 12]
const CLOSED_DEBT_STATES = new Set(['settled', 'written_off'])

const safeCents = (value) => {
  try {
    return toCents(value ?? 0)
  } catch {
    return 0
  }
}
const pad = (value) => String(value).padStart(2, '0')
const keyOf = (date) =>
  date.getFullYear() +
  '-' +
  pad(date.getMonth() + 1) +
  '-' +
  pad(date.getDate())
const isKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))
const dateOnly = (value) => String(value || '').slice(0, 10)

function parseKey(value) {
  const [year, month, day] = String(value).split('-').map(Number)
  return new Date(year, month - 1, day)
}

function addDays(key, days) {
  const date = parseKey(key)
  date.setDate(date.getDate() + days)
  return keyOf(date)
}

export function daysBetween(fromKey, toKey) {
  const from = parseKey(fromKey)
  const to = parseKey(toKey)
  return Math.round(
    (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
      Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
      DAY_MS,
  )
}

/** Día concreto de un mes, ajustado si el mes es más corto (31 → 28 o 30). */
function dayInMonth(year, monthIndex, day) {
  const last = new Date(year, monthIndex + 1, 0).getDate()
  return keyOf(new Date(year, monthIndex, Math.min(day, last)))
}

function firstDayOfNextMonth(key) {
  const date = parseKey(key)
  return keyOf(new Date(date.getFullYear(), date.getMonth() + 1, 1))
}

const normalize = (value) =>
  String(value || '')
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

export function isPayrollIncome(income) {
  const text = normalize(income?.categoria) + ' ' + normalize(income?.concepto)
  return /\b(nomina|salario|sueldo)\b/.test(text)
}

/**
 * Deduce el día de cobro a partir de las nóminas de los últimos meses.
 * Devuelve null si no hay nóminas apuntadas.
 */
export function detectPayday(incomes, today) {
  const since = addDays(today, -120)
  const rows = (Array.isArray(incomes) ? incomes : [])
    .filter(isPayrollIncome)
    .map((income) => ({
      date: dateOnly(income.fecha),
      cents: safeCents(income.monto),
    }))
    .filter(
      (row) =>
        isKey(row.date) &&
        row.date >= since &&
        row.date <= today &&
        row.cents > 0,
    )
    .sort((a, b) => b.date.localeCompare(a.date))
  if (!rows.length) return null

  const recent = rows.slice(0, 3)
  const days = recent
    .map((row) => Number(row.date.slice(8, 10)))
    .sort((a, b) => a - b)
  const dayOfMonth = days[Math.floor(days.length / 2)]
  const amountCents = Math.round(
    recent.reduce((sum, row) => sum + row.cents, 0) / recent.length,
  )

  const base = parseKey(today)
  let next = dayInMonth(base.getFullYear(), base.getMonth(), dayOfMonth)
  // Si la nómina de este mes ya llegó (o el día ya pasó), la próxima es la del mes siguiente.
  const receivedRecently = rows[0].date > addDays(next, -10)
  if (next <= today || receivedRecently) {
    next = dayInMonth(base.getFullYear(), base.getMonth() + 1, dayOfMonth)
  }
  const after = parseKey(next)
  const following = dayInMonth(
    after.getFullYear(),
    after.getMonth() + 1,
    dayOfMonth,
  )
  return { dayOfMonth, nextDate: next, followingDate: following, amountCents }
}

function linkedTransactionIds(fixedPayments, installmentPlans) {
  const ids = new Set()
  for (const payment of fixedPayments) {
    for (const record of payment.historialPagos || [])
      if (record?.transactionId) ids.add(String(record.transactionId))
  }
  for (const plan of installmentPlans) {
    for (const row of plan.historialCuotas || [])
      if (row?.transactionId) ids.add(String(row.transactionId))
  }
  return ids
}

/**
 * Gasto normal por día en los últimos 90 días, sin contar los pagos fijos ni
 * las cuotas (esos ya se restan aparte).
 */
export function averageDailySpendingCents({
  expenses = [],
  fixedPayments = [],
  installmentPlans = [],
  today,
}) {
  const linked = linkedTransactionIds(fixedPayments, installmentPlans)
  const since = addDays(today, -SPENDING_WINDOW_DAYS)
  const rows = (Array.isArray(expenses) ? expenses : []).filter((expense) => {
    const date = dateOnly(expense.fecha)
    return (
      isKey(date) &&
      date >= since &&
      date < today &&
      !linked.has(String(expense.id))
    )
  })
  if (!rows.length) return 0
  const total = rows.reduce(
    (sum, expense) => sum + Math.max(0, safeCents(expense.monto)),
    0,
  )
  const first = rows.reduce(
    (min, expense) =>
      dateOnly(expense.fecha) < min ? dateOnly(expense.fecha) : min,
    today,
  )
  const span = Math.min(
    SPENDING_WINDOW_DAYS,
    Math.max(MIN_SPENDING_SPAN_DAYS, daysBetween(first, today)),
  )
  return Math.round(total / span)
}

/** Pagos fijos, cuotas y deudas pendientes con fecha anterior a `until`. */
export function obligationsBefore({
  fixedPayments = [],
  installmentPlans = [],
  debts = [],
  from,
  until,
  includeOverdue = false,
}) {
  const start = includeOverdue ? addDays(from, -OVERDUE_LOOKBACK_DAYS) : from
  const end = addDays(until, -1)
  const items = []
  if (end >= start) {
    for (const event of buildCalendarEvents(
      fixedPayments,
      installmentPlans,
      [],
      parseKey(start),
      parseKey(end),
    )) {
      if (event.status !== 'planned') continue
      if (event.type !== 'fixed' && event.type !== 'installment') continue
      items.push({
        kind: event.type,
        title:
          event.type === 'installment'
            ? String(event.title).replace(/ · cuota \d+$/, '')
            : event.title,
        date: event.date,
        cents: Math.max(0, safeCents(event.amount)),
      })
    }
  }
  for (const debt of Array.isArray(debts) ? debts : []) {
    if (debt?.direction !== 'payable') continue
    if (CLOSED_DEBT_STATES.has(String(debt.status || ''))) continue
    const dueOn = dateOnly(debt.dueOn)
    if (!isKey(dueOn) || dueOn >= until) continue
    if (!includeOverdue && dueOn < from) continue
    const cents = safeCents(debt.outstandingAmount)
    if (cents <= 0) continue
    items.push({
      kind: 'debt',
      title: debt.personName || 'Deuda',
      date: dueOn,
      cents,
    })
  }
  const sum = (kind) =>
    items
      .filter((item) => item.kind === kind)
      .reduce((total, item) => total + item.cents, 0)
  return {
    items: items.sort((a, b) => a.date.localeCompare(b.date)),
    fixedCents: sum('fixed'),
    installmentCents: sum('installment'),
    debtCents: sum('debt'),
    totalCents: items.reduce((total, item) => total + item.cents, 0),
  }
}

const isEur = (item) =>
  String(item?.currencyCode || 'EUR')
    .trim()
    .toUpperCase() === 'EUR'

/** Situación de partida: dinero libre de verdad hasta la próxima nómina. */
export function buildAffordabilityBase({
  accounts = [],
  reservations = [],
  expenses = [],
  incomes = [],
  fixedPayments = [],
  installmentPlans = [],
  debts = [],
  cushionCents = 0,
  today,
}) {
  const fixed = Array.isArray(fixedPayments) ? fixedPayments : []
  const plans = Array.isArray(installmentPlans) ? installmentPlans : []
  const activeAccounts = (Array.isArray(accounts) ? accounts : []).filter(
    (account) => account.isActive !== false && isEur(account),
  )
  const balanceCents = activeAccounts.reduce(
    (sum, account) => sum + safeCents(account.balance),
    0,
  )
  const activeReservations = (
    Array.isArray(reservations) ? reservations : []
  ).filter(
    (item) =>
      item.status === 'active' &&
      item.accountIsActive !== false &&
      isEur(item) &&
      safeCents(item.amount) > 0,
  )
  const reservedCents = activeReservations.reduce(
    (sum, item) => sum + safeCents(item.amount),
    0,
  )

  const payday = detectPayday(incomes, today)
  const horizon = payday ? payday.nextDate : firstDayOfNextMonth(today)
  const days = Math.max(1, daysBetween(today, horizon))
  const dailyCents = averageDailySpendingCents({
    expenses,
    fixedPayments: fixed,
    installmentPlans: plans,
    today,
  })
  const normalCents = dailyCents * days
  const obligations = obligationsBefore({
    fixedPayments: fixed,
    installmentPlans: plans,
    debts,
    from: today,
    until: horizon,
    includeOverdue: true,
  })
  const cushion = Math.max(0, Math.round(Number(cushionCents) || 0))
  const freeCents =
    balanceCents -
    obligations.totalCents -
    reservedCents -
    normalCents -
    cushion

  let nextPeriod = null
  if (payday) {
    const nextObligations = obligationsBefore({
      fixedPayments: fixed,
      installmentPlans: plans,
      debts,
      from: payday.nextDate,
      until: payday.followingDate,
    })
    const nextDays = daysBetween(payday.nextDate, payday.followingDate)
    const nextNormal = dailyCents * nextDays
    nextPeriod = {
      from: payday.nextDate,
      until: payday.followingDate,
      incomeCents: payday.amountCents,
      obligationsCents: nextObligations.totalCents,
      normalCents: nextNormal,
      freeCents:
        freeCents +
        payday.amountCents -
        nextObligations.totalCents -
        nextNormal,
    }
  }

  return {
    today,
    horizon,
    byPayday: Boolean(payday),
    days,
    payday,
    accountCount: activeAccounts.length,
    accountNames: activeAccounts.map((account) => account.name).filter(Boolean),
    balanceCents,
    reservedCents,
    reservations: activeReservations
      .map((item) => ({ name: item.name, cents: safeCents(item.amount) }))
      .sort((a, b) => b.cents - a.cents),
    obligations,
    dailyCents,
    normalCents,
    cushionCents: cushion,
    freeCents,
    nextPeriod,
  }
}

/** «bien», «justo» o «no» según lo que quedaría después de la compra. */
export function verdictFor(remainingCents, referenceCents) {
  if (remainingCents < 0) return 'no'
  const margin = Math.max(
    MIN_MARGIN_CENTS,
    Math.round(Math.max(0, referenceCents) * MARGIN_SHARE),
  )
  return remainingCents < margin ? 'justo' : 'bien'
}

function endOfMonthAfter(today, months) {
  const date = parseKey(today)
  return keyOf(new Date(date.getFullYear(), date.getMonth() + months + 1, 0))
}

/** Aporte mensual redondeado hacia arriba a 10 € para llegar en `months` meses. */
export function savingPlan(amountCents, today, months) {
  const monthly = Math.ceil(amountCents / months / 1000) * 1000
  return {
    months,
    monthlyCents: monthly,
    targetDate: endOfMonthAfter(today, months),
  }
}

export function evaluatePurchase(base, amountCents, { installments = 6 } = {}) {
  const amount = Math.max(0, Math.round(Number(amountCents) || 0))
  const reference = base.freeCents
  const remaining = base.freeCents - amount
  const result = {
    amountCents: amount,
    remainingCents: remaining,
    verdict: verdictFor(remaining, reference),
    shareOfFree: base.freeCents > 0 ? amount / base.freeCents : null,
    options: [],
    plans: [],
  }
  if (amount <= 0 || result.verdict === 'bien') return result

  if (base.nextPeriod) {
    const left = base.nextPeriod.freeCents - amount
    result.options.push({
      kind: 'wait',
      date: base.nextPeriod.from,
      remainingCents: left,
      verdict: verdictFor(left, base.nextPeriod.freeCents),
    })
  }
  const count = INSTALLMENT_CHOICES.includes(installments) ? installments : 6
  const installmentCents = Math.ceil(amount / count)
  const afterInstallment = base.freeCents - installmentCents
  result.options.push({
    kind: 'installments',
    count,
    installmentCents,
    remainingCents: afterInstallment,
    verdict: verdictFor(afterInstallment, reference),
  })
  if (base.reservedCents > 0) {
    const afterReserves = base.freeCents + base.reservedCents - amount
    result.options.push({
      kind: 'reserves',
      names: base.reservations.slice(0, 2).map((item) => item.name),
      remainingCents: afterReserves,
      verdict: verdictFor(afterReserves, base.freeCents + base.reservedCents),
    })
  }
  result.plans = [3, 6].map((months) => savingPlan(amount, base.today, months))
  return result
}
