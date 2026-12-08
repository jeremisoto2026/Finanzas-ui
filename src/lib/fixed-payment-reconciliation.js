const DAY_MS = 24 * 60 * 60 * 1000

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
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  )
    return null
  return Math.floor(date.getTime() / DAY_MS)
}

/**
 * Normaliza el nombre de un comercio igual que la base de datos
 * (normalize_fixed_payment_merchant): minúsculas, espacios simples y 80 caracteres.
 */
export function normalizeMerchantName(value) {
  const normalized = String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .slice(0, 80)
  return normalized || null
}

function isVariableAmount(payment) {
  return payment.amount_mode === 'variable' || payment.montoVariable === true
}

function learnedMerchants(payment) {
  const list = payment.merchant_patterns || payment.comerciosRecordados || []
  return Array.isArray(list) ? list : []
}

/** Diferencia de importe aceptada, en céntimos, según cómo se vincula. */
export function reconciliationToleranceCents(
  paymentCents,
  matchMode,
  variable,
) {
  if (matchMode === 'manual')
    return Math.max(1000, Math.round(paymentCents * 0.5))
  if (matchMode === 'learned' || variable)
    return Math.max(500, Math.round(paymentCents * 0.25))
  return Math.max(50, Math.round(paymentCents * 0.02))
}

function nextDueDate(payment) {
  return String(
    payment.next_due_on || payment.nextDueOn || payment.fechaInicio || '',
  ).slice(0, 10)
}

function hasPeriodRecord(payment, periodKey) {
  const records = payment.fixed_payment_records || payment.historialPagos || []
  return records.some(
    (record) =>
      String(
        record.period_key || record.periodo || record.vencimiento || '',
      ).slice(0, 10) === periodKey,
  )
}

function evaluateCandidate(transaction, payment, windowDays, manual = false) {
  if (
    !payment ||
    (payment.status && payment.status !== 'active') ||
    payment.activo === false
  )
    return null
  const periodKey = nextDueDate(payment)
  const dueDay = dayNumber(periodKey)
  const paidDay = dayNumber(
    transaction.occurredOn || transaction.occurred_on || transaction.fecha,
  )
  const transactionCents = cents(transaction.amount ?? transaction.monto)
  const paymentCents = cents(payment.amount ?? payment.monto)
  if (
    dueDay === null ||
    paidDay === null ||
    transactionCents === null ||
    paymentCents === null
  )
    return null
  if (
    paymentCents <= 0 ||
    transactionCents <= 0 ||
    hasPeriodRecord(payment, periodKey)
  )
    return null

  const dayDistance = Math.abs(paidDay - dueDay)
  if (dayDistance > windowDays) return null
  const merchant = normalizeMerchantName(
    transaction.merchant || transaction.description || transaction.concepto,
  )
  const merchantMatches = Boolean(
    merchant && learnedMerchants(payment).includes(merchant),
  )
  const matchMode = manual ? 'manual' : merchantMatches ? 'learned' : 'strict'
  const amountDifferenceCents = Math.abs(transactionCents - paymentCents)
  const toleranceCents = reconciliationToleranceCents(
    paymentCents,
    matchMode,
    isVariableAmount(payment),
  )
  if (amountDifferenceCents > toleranceCents) return null

  const fixedAccountId =
    payment.account_id || payment.accountId || payment.cuentaId || null
  const transactionAccountId =
    transaction.accountId || transaction.account_id || null
  const accountMatches = fixedAccountId
    ? fixedAccountId === transactionAccountId
    : null
  const fixedCategoryId =
    payment.category_id || payment.categoryId || payment.categoriaId || null
  const transactionCategoryId =
    transaction.categoryId || transaction.category_id || null
  const categoryMatches = Boolean(
    fixedCategoryId &&
    transactionCategoryId &&
    fixedCategoryId === transactionCategoryId,
  )

  const amountScore =
    amountDifferenceCents === 0
      ? 58
      : Math.max(
          32,
          58 - Math.round((amountDifferenceCents / toleranceCents) * 24),
        )
  const dateScore = 28 - dayDistance * 2
  const accountScore =
    accountMatches === true ? 28 : accountMatches === false ? -24 : 8
  const categoryScore = categoryMatches ? 12 : 0
  const merchantScore = merchantMatches ? 30 : 0
  const paymentName = normalizeMerchantName(payment.name || payment.nombre)
  const nameMentioned = Boolean(
    paymentName && merchant && merchant.includes(paymentName),
  )
  const score =
    amountScore + dateScore + accountScore + categoryScore + merchantScore

  return {
    paymentId: payment.id,
    name: payment.name || payment.nombre || 'Pago fijo',
    periodKey,
    dueOn: periodKey,
    amount: Number(payment.amount ?? payment.monto),
    amountDifference: amountDifferenceCents / 100,
    dayDistance,
    score,
    accountMatches,
    categoryMatches,
    exactAmount: amountDifferenceCents === 0,
    accountMismatch: accountMatches === false,
    merchantMatches,
    nameMentioned,
    matchMode,
  }
}

/**
 * Matches an already-posted expense to the next unpaid fixed-payment period.
 * Category/name differences are deliberately not disqualifying: amount, date,
 * account and uniqueness decide whether the link is safe to apply automatically.
 */
export function findFixedPaymentReconciliation(
  transaction,
  fixedPayments,
  options = {},
) {
  const windowDays = Number.isInteger(options.windowDays)
    ? options.windowDays
    : 7
  const candidates = (Array.isArray(fixedPayments) ? fixedPayments : [])
    .map((payment) => evaluateCandidate(transaction || {}, payment, windowDays))
    .filter(Boolean)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.dayDistance - b.dayDistance ||
        a.amountDifference - b.amountDifference,
    )

  const first = candidates[0] || null
  const second = candidates[1] || null
  const automaticMatch =
    first && first.score >= 82 && (!second || first.score - second.score >= 12)
      ? first
      : null

  if (automaticMatch) return { automaticMatch, suggestions: [] }

  let suggestions = candidates
    .filter((candidate) => candidate.score >= 52)
    .slice(0, 3)
  if (suggestions.length === 0) {
    // Importe muy distinto del previsto: solo se propone si la categoría
    // coincide o el concepto menciona el pago fijo, y siempre lo elige la persona.
    suggestions = (Array.isArray(fixedPayments) ? fixedPayments : [])
      .map((payment) =>
        evaluateCandidate(transaction || {}, payment, windowDays, true),
      )
      .filter(
        (candidate) =>
          candidate && (candidate.categoryMatches || candidate.nameMentioned),
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
  }
  return { automaticMatch: null, suggestions }
}
