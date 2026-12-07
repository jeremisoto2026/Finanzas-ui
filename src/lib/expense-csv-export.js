const HEADERS = [
  'Fecha',
  'Concepto',
  'Método',
  'Categoría',
  'Cuenta',
  'Monto',
  'Origen',
  'Progreso',
]

/** CSV del listado de gastos visible (mismo formato que antes de separarlo). */
export function buildExpensesCsv(gastos) {
  const filas = gastos.map((g) =>
    [
      g.fecha,
      g.concepto,
      g.metodo,
      g.categoria,
      g.cuenta,
      g.monto,
      g.origen || 'normal',
      g.infoProgreso || '',
    ].join(','),
  )
  return [HEADERS.join(','), ...filas].join('\n')
}

export function downloadExpensesCsv(gastos, range) {
  const blob = new Blob([buildExpensesCsv(gastos)], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `gastos_${range?.start || 'todos'}_${range?.end || ''}.csv`
  link.click()

  setTimeout(() => URL.revokeObjectURL(url), 100)
}
