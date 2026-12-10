/**
 * Presupuesto sugerido para una categoría a partir de lo gastado en los meses
 * anteriores. Usa la mediana (un mes raro no la dispara) y redondea hacia
 * arriba a 5 €. Todo en céntimos enteros y sin dependencias.
 */
export const SUGGESTION_MONTHS = 3
const ROUND_TO_CENTS = 500

function previousMonths(month, count) {
  const [year, monthNumber] = String(month).split('-').map(Number)
  if (!year || !monthNumber) return []
  const months = []
  for (let back = 1; back <= count; back += 1) {
    const date = new Date(Date.UTC(year, monthNumber - 1 - back, 1))
    months.push(
      `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`,
    )
  }
  return months
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

/**
 * @param expenses gastos con { fecha: 'AAAA-MM-DD', categoria, monto }
 * @param category categoría del presupuesto
 * @param month mes del presupuesto, 'AAAA-MM'
 * @returns { cents, months: [{ month, cents }] } o null si no hay historia
 */
export function suggestBudget(expenses, category, month) {
  if (!category || !month) return null
  const months = previousMonths(month, SUGGESTION_MONTHS)
  const totals = new Map(months.map((key) => [key, 0]))
  for (const expense of expenses || []) {
    if (expense?.categoria !== category) continue
    const key = String(expense.fecha || '').slice(0, 7)
    if (!totals.has(key)) continue
    totals.set(
      key,
      totals.get(key) + Math.round(Number(expense.monto || 0) * 100),
    )
  }
  const values = months.map((key) => totals.get(key))
  // Con menos de dos meses con gasto no hay costumbre que sugerir.
  if (values.filter((cents) => cents > 0).length < 2) return null
  const typical = median(values)
  if (typical <= 0) return null
  return {
    cents: Math.ceil(typical / ROUND_TO_CENTS) * ROUND_TO_CENTS,
    months: months
      .slice()
      .reverse()
      .map((key) => ({ month: key, cents: totals.get(key) })),
  }
}
