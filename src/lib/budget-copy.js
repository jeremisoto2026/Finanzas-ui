const fold = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

/** Mes siguiente en formato AAAA-MM. */
export function nextMonth(month) {
  const [year, monthNumber] = String(month).split('-').map(Number)
  const date = new Date(Date.UTC(year, monthNumber, 1))
  return date.toISOString().slice(0, 7)
}

/**
 * Qué presupuestos copiar y a qué mes. Si el mes en curso aún no tiene
 * presupuestos se rellena ese; si ya los tiene, el siguiente. Se copian los
 * del último mes anterior que tenga presupuestos, saltando las categorías que
 * el mes de destino ya tiene. Devuelve null si no hay nada que copiar.
 */
export function planBudgetCopy(budgets, currentMonth) {
  const list = (Array.isArray(budgets) ? budgets : []).filter(
    (item) => /^\d{4}-\d{2}$/.test(String(item?.month || '')) && item.category,
  )
  const hasCurrent = list.some((item) => item.month === currentMonth)
  const targetMonth = hasCurrent ? nextMonth(currentMonth) : currentMonth
  const sourceMonth = [...new Set(list.map((item) => item.month))]
    .filter((month) => month < targetMonth)
    .sort()
    .pop()
  if (!sourceMonth) return null

  const taken = new Set(
    list
      .filter((item) => item.month === targetMonth)
      .map((item) => fold(item.category)),
  )
  const seen = new Set()
  const items = []
  for (const item of list) {
    const key = fold(item.category)
    if (item.month !== sourceMonth || taken.has(key) || seen.has(key)) continue
    seen.add(key)
    items.push({
      month: targetMonth,
      category: item.category,
      amount: item.amount,
      notes: item.notes || '',
    })
  }
  return items.length ? { sourceMonth, targetMonth, items } : null
}
