const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  useGrouping: 'always',
  currency: 'EUR',
})
export const formatEuros = (value) => euroFormatter.format(Number(value || 0))
