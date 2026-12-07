// Formato de importes y fechas en la bandeja de capturas automáticas.
export const formatAmount = (amount, currencyCode = 'EUR') =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: currencyCode || 'EUR',
  }).format(Number(amount || 0))

export const formatDate = (value) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible'
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}
