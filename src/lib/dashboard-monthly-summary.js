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

function previousMonthOf(month) {
  const [year, monthNumber] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, monthNumber - 2, 1))
  return date.toISOString().slice(0, 7)
}

function sumExpenseCents(expenses, month, lastDay) {
  return (Array.isArray(expenses) ? expenses : []).reduce((total, item) => {
    const fecha = String(item?.fecha || '')
    if (fecha.slice(0, 7) !== month) return total
    if (lastDay && Number(fecha.slice(8, 10)) > lastDay) return total
    const amount = Number(item?.monto)
    if (!Number.isFinite(amount) || amount <= 0) return total
    return total + Math.round(amount * 100)
  }, 0)
}

/**
 * Compara el gasto de un mes con el del mes anterior. Si el mes es el actual,
 * compara solo hasta el mismo día («a estas alturas») para que sea justo.
 * Devuelve el cambio en porcentaje entero, o null si el mes anterior no tuvo gastos.
 */
export function compareWithPreviousMonth({ expenses = [], month, today }) {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return null
  const todayMonth = getMadridMonth(today || new Date())
  const isCurrent = month === todayMonth
  const day = isCurrent
    ? Number(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Europe/Madrid',
          day: 'numeric',
        }).format(today || new Date()),
      )
    : null
  const previousMonth = previousMonthOf(month)
  const currentCents = sumExpenseCents(expenses, month, day)
  const previousCents = sumExpenseCents(expenses, previousMonth, day)
  if (previousCents === 0) return null
  return {
    previousMonth,
    partial: isCurrent,
    currentCents,
    previousCents,
    changePercent: Math.round(
      ((currentCents - previousCents) / previousCents) * 100,
    ),
  }
}
