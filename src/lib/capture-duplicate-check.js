// Antes de registrar una compra detectada, busca un gasto ya apuntado con el
// mismo importe el mismo día o el anterior/siguiente: por ejemplo, el aviso del
// banco y el de Google Wallet que no se pudieron unir, o un gasto apuntado a mano.
// Nunca descarta nada por su cuenta: solo devuelve el candidato para preguntar.

const DAY_MS = 24 * 60 * 60 * 1000

function toCents(value) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(number * 100) : null
}

function dayNumber(isoDate) {
  const time = Date.parse(String(isoDate || '').slice(0, 10) + 'T00:00:00Z')
  return Number.isFinite(time) ? Math.round(time / DAY_MS) : null
}

/** Fechas ISO (aaaa-mm-dd) del día anterior y siguiente, para la consulta. */
export function duplicateSearchRange(occurredOn) {
  const day = dayNumber(occurredOn)
  if (day === null) return null
  const iso = (value) => new Date(value * DAY_MS).toISOString().slice(0, 10)
  return { from: iso(day - 1), to: iso(day + 1) }
}

/**
 * Devuelve el gasto más cercano en fecha con el mismo importe exacto, o null.
 * `idempotencyKey` excluye el gasto que esta misma compra ya creó.
 */
export function findPossibleDuplicate(
  transactions,
  { amount, occurredOn, idempotencyKey } = {},
) {
  const cents = toCents(amount)
  const day = dayNumber(occurredOn)
  if (cents === null || cents <= 0 || day === null) return null
  const candidates = (Array.isArray(transactions) ? transactions : [])
    .filter((item) => item && item.kind !== 'income')
    .filter(
      (item) => !idempotencyKey || item.idempotency_key !== idempotencyKey,
    )
    .filter((item) => toCents(item.amount) === cents)
    .map((item) => ({ item, itemDay: dayNumber(item.occurred_on) }))
    .filter(({ itemDay }) => itemDay !== null)
    .map(({ item, itemDay }) => ({ item, distance: Math.abs(itemDay - day) }))
    .filter(({ distance }) => distance <= 1)
    .sort((left, right) => left.distance - right.distance)
  return candidates[0]?.item || null
}
