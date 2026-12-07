/** Minúsculas sin tildes ni signos, para comparar textos escritos a mano o de bancos. */
export function foldText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim()
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Número de día absoluto de una fecha YYYY-MM-DD, o null si no es válida. */
export function dayNumber(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(
    String(value || '').slice(0, 10),
  )
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month ||
    date.getUTCDate() !== day
  )
    return null
  return Math.round(date.getTime() / DAY_MS)
}

export function dateFromDayNumber(day) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

export function median(values) {
  const sorted = values
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b)
  if (!sorted.length) return 0
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}
