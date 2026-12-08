import { parsePositiveIncomeAmount } from './income-amount.js'

// Importes reales de los pagos fijos: lo previsto frente a lo pagado.
// Todos los cálculos se hacen en céntimos enteros.

const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
})

function toCentsOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return Math.round((number + Number.EPSILON) * 100)
}

const euros = (cents) => euroFormatter.format(cents / 100)

/** Lee el importe escrito por la persona («298,31» o «298.31»). */
export function parsePaidAmount(value) {
  return parsePositiveIncomeAmount(value)
}

/** Importe con coma decimal para rellenar una casilla: 300 → «300,00». */
export function formatAmountInput(value) {
  const cents = toCentsOrNull(value)
  if (cents === null || cents <= 0) return ''
  return (cents / 100).toFixed(2).replace('.', ',')
}

/**
 * Compara lo pagado con lo previsto.
 * Devuelve null si falta alguno de los dos importes.
 */
export function describeAmountDifference(paid, planned) {
  const paidCents = toCentsOrNull(paid)
  const plannedCents = toCentsOrNull(planned)
  if (paidCents === null || plannedCents === null) return null
  const differenceCents = paidCents - plannedCents
  if (differenceCents === 0) {
    return { tone: 'equal', differenceCents, text: 'Igual que lo previsto' }
  }
  if (differenceCents < 0) {
    return {
      tone: 'less',
      differenceCents,
      text: `${euros(-differenceCents)} menos de lo previsto`,
    }
  }
  return {
    tone: 'more',
    differenceCents,
    text: `${euros(differenceCents)} más de lo previsto`,
  }
}

/**
 * Historial de un pago fijo con lo previsto y lo pagado en cada periodo.
 * Los periodos antiguos no guardaban el importe previsto: se usa el actual.
 */
export function summarizeFixedPaymentHistory(history, currentPlanned) {
  const fallbackPlannedCents = toCentsOrNull(currentPlanned)
  const rows = (Array.isArray(history) ? history : [])
    .map((record) => {
      const paidCents = toCentsOrNull(record.monto)
      const savedPlannedCents = toCentsOrNull(record.montoPrevisto)
      const plannedCents = savedPlannedCents ?? fallbackPlannedCents
      if (paidCents === null || plannedCents === null) return null
      return {
        id: record.id,
        period: record.periodo || record.vencimiento || '',
        paidOn: record.fechaPago || '',
        account: record.cuenta || '',
        paid: paidCents / 100,
        planned: plannedCents / 100,
        plannedEstimated: savedPlannedCents === null,
        difference: describeAmountDifference(
          paidCents / 100,
          plannedCents / 100,
        ),
      }
    })
    .filter(Boolean)
    .sort((a, b) => String(b.period).localeCompare(String(a.period)))

  const totalPaidCents = rows.reduce(
    (sum, row) => sum + Math.round(row.paid * 100),
    0,
  )
  const totalPlannedCents = rows.reduce(
    (sum, row) => sum + Math.round(row.planned * 100),
    0,
  )
  return {
    rows,
    count: rows.length,
    totalPaid: totalPaidCents / 100,
    totalPlanned: totalPlannedCents / 100,
    averagePaid: rows.length
      ? Math.round(totalPaidCents / rows.length) / 100
      : 0,
    totalDifference: rows.length
      ? describeAmountDifference(totalPaidCents / 100, totalPlannedCents / 100)
      : null,
  }
}
