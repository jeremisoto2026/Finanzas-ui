import { fromCents, toCents } from './finance-core.js'

const CLOSED_STATES = new Set(['settled', 'written_off'])

function isOpenWithBalance(debt) {
  return (
    !CLOSED_STATES.has(String(debt?.status || '')) &&
    Number(debt?.outstandingAmount || 0) > 0
  )
}

/**
 * Deudas con vencimiento en el mes consultado. En el mes actual también se
 * incluyen las vencidas de meses anteriores que siguen pendientes, porque
 * todavía hay que pagarlas (o cobrarlas).
 * Solo «Debes» se resta de la previsión; «Te deben» es informativo hasta cobrarlo.
 */
export function summarizeDebtsForMonth(debts, month, today) {
  const rows = (Array.isArray(debts) ? debts : []).filter(isOpenWithBalance)
  const currentMonth = String(today || '').slice(0, 7)
  const dueInMonth = (debt) => {
    const dueOn = String(debt.dueOn || '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueOn)) return false
    const dueMonth = dueOn.slice(0, 7)
    return dueMonth === month || (month === currentMonth && dueMonth < month)
  }
  const sum = (items) =>
    fromCents(
      items.reduce(
        (total, debt) => total + toCents(debt.outstandingAmount || 0),
        0,
      ),
    )
  const payable = rows.filter(
    (debt) => debt.direction === 'payable' && dueInMonth(debt),
  )
  const receivable = rows.filter(
    (debt) => debt.direction === 'receivable' && dueInMonth(debt),
  )
  const hasDueDate = (debt) =>
    /^\d{4}-\d{2}-\d{2}$/.test(String(debt.dueOn || '').slice(0, 10))
  const undatedPayable = rows.filter(
    (debt) => debt.direction === 'payable' && !hasDueDate(debt),
  )
  const undatedReceivable = rows.filter(
    (debt) => debt.direction === 'receivable' && !hasDueDate(debt),
  )
  const overdue = rows.filter((debt) => {
    const dueOn = String(debt.dueOn || '').slice(0, 10)
    return dueOn && today && dueOn < today
  })
  return {
    payableDue: sum(payable),
    payableCount: payable.length,
    receivableDue: sum(receivable),
    receivableCount: receivable.length,
    overdueCount: overdue.length,
    // Sin fecha no se pueden situar en ningún mes: se muestran aparte y no cambian la previsión.
    undatedPayable: sum(undatedPayable),
    undatedPayableCount: undatedPayable.length,
    undatedReceivable: sum(undatedReceivable),
    undatedReceivableCount: undatedReceivable.length,
  }
}
