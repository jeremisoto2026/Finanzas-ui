import { findFixedPaymentReconciliation } from './fixed-payment-reconciliation.js'

// «Pagos esperados»: los pagos fijos y las cuotas ya dicen qué importe se
// cobrará y cuándo. Un aviso del banco que encaja con uno de ellos se propone
// como ese pago, en lugar de como un gasto suelto.

const DAY_MS = 24 * 60 * 60 * 1000
export const EXPECTED_WINDOW_DAYS = 7

function cents(value) {
  const number = Number(value)
  return Number.isFinite(number)
    ? Math.round((number + Number.EPSILON) * 100)
    : null
}

function dayNumber(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    String(value || '').slice(0, 10),
  )
  if (!match) return null
  return Math.floor(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY_MS,
  )
}

/** Fecha local (Madrid) de un aviso, en formato AAAA-MM-DD. */
export function madridDateKey(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function installmentCandidates(item, installments) {
  const itemCents = cents(item.amount)
  const itemDay = dayNumber(item.occurredOn)
  if (itemCents === null || itemDay === null) return []
  return (Array.isArray(installments) ? installments : [])
    .filter((installment) => {
      const plan = installment.installment_plans || installment.plan || {}
      if (installment.transaction_id) return false
      if (installment.status && installment.status !== 'scheduled') return false
      if (plan.status && plan.status !== 'active') return false
      // La función de la base de datos exige el importe exacto de la cuota.
      if (cents(installment.amount) !== itemCents) return false
      const dueOn = String(installment.due_on || '').slice(0, 10)
      if (installment.due_date_precision === 'month') {
        return dueOn.slice(0, 7) === String(item.occurredOn).slice(0, 7)
      }
      const dueDay = dayNumber(dueOn)
      return (
        dueDay !== null && Math.abs(itemDay - dueDay) <= EXPECTED_WINDOW_DAYS
      )
    })
    .map((installment) => {
      const plan = installment.installment_plans || installment.plan || {}
      const dueOn = String(installment.due_on || '').slice(0, 10)
      return {
        kind: 'installment',
        obligationKey: 'installment:' + installment.id,
        installmentId: installment.id,
        planId: installment.plan_id,
        name:
          (plan.name || 'Compra a cuotas') +
          ' · cuota ' +
          installment.installment_number,
        amount: Number(installment.amount),
        dueOn,
        dayDistance: Math.abs(itemDay - (dayNumber(dueOn) ?? itemDay)),
        categoryId: plan.category_id || null,
      }
    })
}

function fixedCandidate(item, fixedPayments) {
  const { automaticMatch } = findFixedPaymentReconciliation(
    {
      id: item.id,
      amount: item.amount,
      occurredOn: item.occurredOn,
      accountId: item.accountId || null,
      description: item.merchant,
      merchant: item.merchant,
    },
    fixedPayments,
    { windowDays: EXPECTED_WINDOW_DAYS },
  )
  if (!automaticMatch) return null
  const payment = (fixedPayments || []).find(
    (row) => row.id === automaticMatch.paymentId,
  )
  return {
    kind: 'fixed',
    obligationKey: 'fixed:' + automaticMatch.paymentId,
    fixedPaymentId: automaticMatch.paymentId,
    periodKey: automaticMatch.periodKey,
    matchMode: automaticMatch.matchMode,
    learned: automaticMatch.merchantMatches === true,
    name: automaticMatch.name,
    amount: automaticMatch.amount,
    dueOn: automaticMatch.dueOn,
    dayDistance: automaticMatch.dayDistance,
    categoryId: payment?.category_id || payment?.categoriaId || null,
  }
}

/**
 * Empareja avisos pendientes con pagos fijos y cuotas que vencen cerca.
 * Solo propone un emparejamiento cuando es único en los dos sentidos: un aviso
 * que encaja con varios pagos, o un pago que encaja con varios avisos, se
 * queda como gasto normal para que lo decida la persona.
 *
 * items: [{ id, amount, currencyCode, occurredOn, accountId, merchant }]
 */
export function matchExpectedPayments(
  items,
  { fixedPayments = [], installments = [] } = {},
) {
  const proposals = []
  for (const item of Array.isArray(items) ? items : []) {
    if (!item?.id) continue
    if (item.currencyCode && item.currencyCode !== 'EUR') continue
    const candidates = [
      fixedCandidate(item, fixedPayments),
      ...installmentCandidates(item, installments),
    ].filter(Boolean)
    if (candidates.length !== 1) continue
    proposals.push({ itemId: item.id, ...candidates[0] })
  }

  const byObligation = new Map()
  for (const proposal of proposals) {
    const list = byObligation.get(proposal.obligationKey) || []
    list.push(proposal)
    byObligation.set(proposal.obligationKey, list)
  }
  return proposals.filter(
    (proposal) => byObligation.get(proposal.obligationKey).length === 1,
  )
}

/** Avisos de Revisar con los datos que necesita el emparejamiento. */
export function expectedPaymentItems(reviewItems, resolveAccountId) {
  return (Array.isArray(reviewItems) ? reviewItems : []).map((item) => ({
    id: item.id,
    amount: item.amount,
    currencyCode: item.currencyCode || 'EUR',
    occurredOn: madridDateKey(item.occurredAt),
    accountId: resolveAccountId ? resolveAccountId(item) : item.accountId,
    merchant: item.merchant,
  }))
}

/** Lee de Supabase los pagos fijos activos y las cuotas pendientes. */
export async function loadExpectedObligations(supabase) {
  const [fixedResult, installmentResult] = await Promise.all([
    supabase
      .from('fixed_payments')
      .select(
        'id, name, amount, amount_mode, merchant_patterns, next_due_on, account_id, category_id, status, fixed_payment_records(period_key)',
      )
      .eq('status', 'active'),
    supabase
      .from('installments')
      .select(
        'id, plan_id, installment_number, amount, due_on, status, transaction_id, due_date_precision, installment_plans(name, status, category_id)',
      )
      .eq('status', 'scheduled')
      .is('transaction_id', null)
      .limit(200),
  ])
  if (fixedResult.error) throw fixedResult.error
  if (installmentResult.error) throw installmentResult.error
  return {
    fixedPayments: fixedResult.data || [],
    installments: installmentResult.data || [],
  }
}
