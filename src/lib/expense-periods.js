import { sumMoney } from './finance-core.js'

// Periods for the Gastos screen. Dates are handled as YYYY-MM-DD strings so the
// grouping never shifts a movement to another day because of the time zone.

export const PERIOD_TYPES = ['semana', 'mes', 'ano']

function parts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''))
  if (!match) return null
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  }
}

function toKey(date) {
  return (
    date.getUTCFullYear() +
    '-' +
    String(date.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(date.getUTCDate()).padStart(2, '0')
  )
}

function utcDate(value) {
  const p = parts(value)
  return p ? new Date(Date.UTC(p.year, p.month - 1, p.day)) : null
}

/** Inclusive [start, end] range (YYYY-MM-DD) of the period that contains `anchor`. Weeks start on Monday. */
export function periodRange(type, anchor) {
  const date = utcDate(anchor)
  if (!date) return null
  if (type === 'semana') {
    const weekday = (date.getUTCDay() + 6) % 7
    const start = new Date(date)
    start.setUTCDate(date.getUTCDate() - weekday)
    const end = new Date(start)
    end.setUTCDate(start.getUTCDate() + 6)
    return { start: toKey(start), end: toKey(end) }
  }
  if (type === 'ano') {
    const year = date.getUTCFullYear()
    return { start: year + '-01-01', end: year + '-12-31' }
  }
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
  const end = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  )
  return { start: toKey(start), end: toKey(end) }
}

/** Moves the anchor one period backwards (-1) or forwards (+1), keeping it on the first day of that period. */
export function shiftPeriod(type, anchor, step) {
  const range = periodRange(type, anchor)
  if (!range) return anchor
  const start = utcDate(range.start)
  if (type === 'semana') start.setUTCDate(start.getUTCDate() + 7 * step)
  else if (type === 'ano') start.setUTCFullYear(start.getUTCFullYear() + step)
  else start.setUTCMonth(start.getUTCMonth() + step)
  return toKey(start)
}

export function inRange(value, range) {
  const key = String(value || '').slice(0, 10)
  return Boolean(
    range &&
    /^\d{4}-\d{2}-\d{2}$/.test(key) &&
    key >= range.start &&
    key <= range.end,
  )
}

export function periodLabel(type, anchor, today) {
  const range = periodRange(type, anchor)
  if (!range) return ''
  const current = periodRange(type, today)
  const isCurrent = current && current.start === range.start
  if (type === 'semana') {
    if (isCurrent) return 'Esta semana'
    const start = utcDate(range.start)
    const end = utcDate(range.end)
    const fmt = (d) =>
      d.toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      })
    return fmt(start) + ' – ' + fmt(end)
  }
  if (type === 'ano') return range.start.slice(0, 4)
  const label = utcDate(range.start).toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function previousPeriodName(type) {
  if (type === 'semana') return 'a la semana anterior'
  if (type === 'ano') return 'al año anterior'
  return 'al mes anterior'
}

/** Whole-percent change from `previous` to `current`, or null when there is nothing to compare. */
export function percentChange(current, previous) {
  const before = Math.round(Number(previous || 0) * 100)
  const now = Math.round(Number(current || 0) * 100)
  if (before <= 0) return null
  return Math.round(((now - before) / before) * 100)
}

/** Por encima de esta subida un porcentaje no se entiende (33409 %): se dice en euros. */
export const MAX_READABLE_PERCENT = 200

/**
 * Cómo contar el cambio respecto al periodo anterior: en porcentaje si es
 * razonable y, si se dispara porque antes casi no hubo nada, con la diferencia
 * en euros (céntimos enteros). Null si no hay con qué comparar.
 */
export function describeChange(current, previous) {
  const before = Math.round(Number(previous || 0) * 100)
  const now = Math.round(Number(current || 0) * 100)
  if (before <= 0) return null
  const diffCents = now - before
  const percent = Math.round((diffCents / before) * 100)
  const up = diffCents > 0
  if (Math.abs(percent) > MAX_READABLE_PERCENT) {
    return { up, kind: 'amount', cents: Math.abs(diffCents) }
  }
  return { up, kind: 'percent', percent: Math.abs(percent) }
}

/** «al mes anterior» → «el mes anterior», para «… más que el mes anterior». */
export function previousPeriodSubject(type) {
  return previousPeriodName(type).replace(/^al /, 'el ')
}

function dayLabel(key, today) {
  const yesterday = utcDate(today)
  if (yesterday) yesterday.setUTCDate(yesterday.getUTCDate() - 1)
  if (key === today) return 'Hoy'
  if (yesterday && key === toKey(yesterday)) return 'Ayer'
  const date = utcDate(key)
  const sameYear = key.slice(0, 4) === String(today || '').slice(0, 4)
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  })
}

/** Groups expenses by day, newest first, with the day total summed in integer cents. */
export function groupExpensesByDay(expenses, today) {
  const groups = new Map()
  for (const expense of expenses || []) {
    const key = String(expense?.fecha || '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(expense)
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, items]) => ({
      key,
      label: dayLabel(key, today),
      total: sumMoney(items, (item) => item.monto || 0),
      items,
    }))
}

/** Categories present in the given expenses, ordered by amount spent. */
export function categoriesBySpend(expenses) {
  const totals = new Map()
  for (const expense of expenses || []) {
    const name = String(expense?.categoria || '').trim() || 'Sin categoría'
    totals.set(
      name,
      (totals.get(name) || 0) + Math.round(Number(expense?.monto || 0) * 100),
    )
  }
  return [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .map(([name]) => name)
}
