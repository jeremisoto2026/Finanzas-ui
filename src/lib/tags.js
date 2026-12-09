/**
 * Etiquetas de los movimientos («viaje-madrid», «navidad»). Las mismas reglas
 * que la base de datos: hasta 10, en minúsculas, de 1 a 40 caracteres, con
 * letras, números, guion y guion bajo. Sin dependencias, para usarse igual en
 * la app y en el servidor.
 */
export const MAX_TAGS = 10
export const TAG_PATTERN = /^[a-z0-9ñáéíóúü][a-z0-9ñáéíóúü_-]{0,39}$/

/** «#Viaje Madrid» → «viaje-madrid». Devuelve '' si no queda nada válido. */
export function normalizeTag(raw) {
  const tag = String(raw || '')
    .normalize('NFC')
    .trim()
    .replace(/^#+/, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9ñáéíóúü_-]/g, '')
    .replace(/^[-_]+/, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40)
  return TAG_PATTERN.test(tag) ? tag : ''
}

/** Normaliza, quita repetidas y se queda con las 10 primeras. */
export function normalizeTags(list) {
  const unique = []
  for (const raw of Array.isArray(list) ? list : []) {
    const tag = normalizeTag(raw)
    if (tag && !unique.includes(tag)) unique.push(tag)
    if (unique.length === MAX_TAGS) break
  }
  return unique
}

/**
 * Saca las etiquetas escritas con # de un texto: «Cena #viaje-madrid» →
 * { text: 'Cena', tags: ['viaje-madrid'] }.
 */
export function extractHashtags(text) {
  const tags = []
  const rest = String(text || '')
    .replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, space, word) => {
      tags.push(word)
      return space
    })
    .replace(/\s{2,}/g, ' ')
    .trim()
  return { text: rest, tags: normalizeTags(tags) }
}

/** Total en céntimos de cada etiqueta, de mayor a menor. */
export function totalsByTag(movements) {
  const byTag = new Map()
  for (const movement of movements || []) {
    const cents = Math.round(Number(movement?.monto || 0) * 100)
    for (const tag of movement?.etiquetas || []) {
      const current = byTag.get(tag) || { tag, cents: 0, count: 0 }
      current.cents += cents
      current.count += 1
      byTag.set(tag, current)
    }
  }
  return [...byTag.values()].sort(
    (a, b) => b.cents - a.cents || a.tag.localeCompare(b.tag, 'es'),
  )
}

/** «Cena» + ['viaje'] → «Cena #viaje», para editar concepto y etiquetas juntos. */
export function joinConceptAndTags(concept, tags) {
  const suffix = (tags || []).map((tag) => '#' + tag).join(' ')
  return [String(concept || '').trim(), suffix].filter(Boolean).join(' ')
}
