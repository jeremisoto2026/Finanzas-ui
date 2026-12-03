import { sumMoney, sumMoneyBy } from './finance-core.js'

/**
 * Builds the accounting summary shown above the expense history.
 *
 * @param {Array<Record<string, any>>} expenses
 */
export function calculateExpenseSummary(expenses = []) {
  const total = sumMoney(expenses, (expense) => expense.monto || 0)
  const groupedAmounts = sumMoneyBy(
    expenses,
    (expense) =>
      String(expense.categoria || 'Sin categoría').trim() || 'Sin categoría',
    (expense) => expense.monto || 0,
  )
  const resumenCategorias = Object.entries(groupedAmounts)
    .map(([categoria, importe]) => ({ categoria, importe }))
    .sort((a, b) => b.importe - a.importe)
    .slice(0, 4)

  return {
    total,
    resumenCategorias,
    estadisticasPorTipo: {
      normal: {
        total,
        count: expenses.length,
        label: 'Gastos registrados',
      },
    },
  }
}
