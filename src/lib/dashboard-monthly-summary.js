export function getMadridMonth(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
  })
    .format(date)
    .slice(0, 7)
}

export function sumMovementsForMonth(movements, month) {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return 0

  const cents = (Array.isArray(movements) ? movements : []).reduce(
    (total, movement) => {
      if (String(movement?.fecha || '').slice(0, 7) !== month) return total
      const amount = Number(movement?.monto)
      if (!Number.isFinite(amount) || amount <= 0) return total
      return total + Math.round(amount * 100)
    },
    0,
  )

  return cents / 100
}

export function calculateMonthlySummary({
  expenses = [],
  incomes = [],
  month,
}) {
  const totalExpenses = sumMovementsForMonth(expenses, month)
  const totalIncomes = sumMovementsForMonth(incomes, month)

  return {
    expenses: totalExpenses,
    incomes: totalIncomes,
    net: Number((totalIncomes - totalExpenses).toFixed(2)),
  }
}
