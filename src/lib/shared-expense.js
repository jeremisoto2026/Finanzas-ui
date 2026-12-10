/**
 * Gasto compartido: pagaste tú y otras personas te deben su parte. Se reparte
 * a partes iguales en céntimos; los céntimos que sobran se quedan en tu parte
 * para que nadie te deba más de lo justo. Sin dependencias.
 */
export const MAX_SHARED_PEOPLE = 8

/** «Ana, Luis y Marta» → ['Ana', 'Luis', 'Marta'], sin repetidos. */
export function parsePeople(text) {
  const seen = new Set()
  const people = []
  for (const raw of String(text || '').split(/\s*(?:,|;|\sy\s|\se\s)\s*/i)) {
    const name = raw.trim().replace(/\s+/g, ' ').slice(0, 120)
    const key = name.toLocaleLowerCase('es')
    if (!name || seen.has(key)) continue
    seen.add(key)
    people.push(name)
  }
  return people.slice(0, MAX_SHARED_PEOPLE)
}

/**
 * @returns { mineCents, shares: [{ person, cents }] } o null si no hay a quién
 * repartir o el importe no da para un céntimo por persona.
 */
export function splitExpense(totalCents, people) {
  const total = Math.round(Number(totalCents))
  const names = people || []
  if (!names.length || !Number.isFinite(total) || total <= 0) return null
  const each = Math.floor(total / (names.length + 1))
  if (each <= 0) return null
  return {
    mineCents: total - each * names.length,
    shares: names.map((person) => ({ person, cents: each })),
  }
}
