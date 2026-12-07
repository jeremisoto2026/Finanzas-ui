// Utilidades de formato y fechas locales del calendario financiero.
export const money = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value) || 0)
export const pad = (value) => String(value).padStart(2, '0')
export const dateKey = (date) =>
  date.getFullYear() +
  '-' +
  pad(date.getMonth() + 1) +
  '-' +
  pad(date.getDate())

export function parseDate(value) {
  if (!value) return null
  const raw = String(value).slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (match)
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? null
    : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
}

export function formatDate(
  value,
  options = { day: 'numeric', month: 'long', year: 'numeric' },
) {
  const date = parseDate(value)
  return date ? date.toLocaleDateString('es-ES', options) : String(value || '')
}
