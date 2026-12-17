import { parseQuickEntry } from './quick-entry-parser.js'
import { extractHashtags, joinConceptAndTags } from './tags.js'
import { spokenNumbersToDigits } from './spoken-numbers.js'

/** Como mucho, cuántos gastos se sacan de una frase. */
export const MAX_ENTRIES = 10

/**
 * El dictado escribe los importes de muchas formas: «3 con 50», «3 euros con
 * 50», «3 euros 50 céntimos». Se pasan a «3,50 €» para que el intérprete los
 * entienda igual que si se hubieran tecleado.
 */
export function normalizeSpokenAmounts(text) {
  return (
    spokenNumbersToDigits(text)
      // «2 euros y medio», «2 y medio»
      .replace(
        /\b(\d{1,6})\s*(?:(?:euros?|€)\s+)?y\s+medio\b/gi,
        (_, euros) => `${euros},50 €`,
      )
      // «medio euro»
      .replace(/\bmedio\s+euro\b/gi, '0,50 €')
      .replace(
        /\b(\d{1,6})\s*(?:euros?|€)\s*(?:con|y)\s*(\d{1,2})\s*(?:céntimos?|centimos?)?\b/gi,
        (_, euros, cents) => `${euros},${cents.padStart(2, '0')} €`,
      )
      .replace(
        /\b(\d{1,6})\s+con\s+(\d{1,2})\b/gi,
        (_, euros, cents) => `${euros},${cents.padStart(2, '0')}`,
      )
      .replace(
        /\b(\d{1,6})\s*(?:euros?|€)\s+(\d{1,2})\s*(?:céntimos?|centimos?)\b/gi,
        (_, euros, cents) => `${euros},${cents.padStart(2, '0')} €`,
      )
      // «3 euros 50»: dos cifras justo detrás de «euros» son los céntimos.
      .replace(
        /\b(\d{1,6})\s*(?:euros?|€)\s+([1-9]\d)\b(?!\s*(?:euros?|€|[.,]\d))/gi,
        (_, euros, cents) => `${euros},${cents} €`,
      )
  )
}

// Separadores entre gastos: «y», «también», «además», «;», saltos de línea y
// comas que no son decimales («3,50» no se parte).
const SEPARATOR =
  /\s*(?:\n+|;|,(?!\d)|\s(?:y|e|tambien|también|ademas|además|luego|despues|después)\s)\s*/i

function hasAmount(segment, context) {
  return parseQuickEntry(segment, context).monto !== null
}

/**
 * Parte una frase con varios gastos en trozos, uno por gasto. Un trozo sin
 * importe («pan» en «pan y leche 5 €») se une al siguiente, o al anterior si es
 * el último, para no inventar gastos.
 */
export function splitEntries(input, context) {
  const parts = String(input || '')
    .split(SEPARATOR)
    .map((part) => part.trim())
    .filter(Boolean)
  const merged = []
  let carry = ''
  for (const part of parts) {
    const text = carry ? `${carry} y ${part}` : part
    if (hasAmount(text, context)) {
      merged.push(text)
      carry = ''
    } else {
      carry = text
    }
  }
  if (carry) {
    if (merged.length) merged[merged.length - 1] += ` y ${carry}`
    else merged.push(carry)
  }
  return merged.slice(0, MAX_ENTRIES)
}

/**
 * Interpreta una frase con uno o varios gastos («ayer 15 en Mercadona y 3,50
 * de café con la Revolut»). La fecha y la cuenta se reparten con sentido:
 * se aplican a los gastos que vienen después del que las nombra y, si solo se
 * nombran al final, a todos. Todo ocurre en el dispositivo.
 */
export function parseQuickEntries(input, context = {}) {
  const normalized = normalizeSpokenAmounts(input)
  const segments = splitEntries(normalized, context)
  const entries = segments.map((segment) => {
    // Las etiquetas (#viaje) no pasan por el intérprete: se devuelven al final
    // del concepto para que el formulario las guarde como etiquetas.
    const { text, tags } = extractHashtags(segment)
    const parsed = parseQuickEntry(text, context)
    return {
      text: segment,
      ...parsed,
      concepto: tags.length
        ? joinConceptAndTags(parsed.concepto, tags)
        : parsed.concepto,
    }
  })
  if (entries.length < 2) return entries

  for (const field of ['fecha', 'cuentaId']) {
    const named = entries
      .map((entry, index) => (entry[field] ? index : -1))
      .filter((index) => index >= 0)
    if (named.length === 1 && named[0] === entries.length - 1) {
      // «… y 3,50 de café con la Revolut»: la cuenta final vale para todos.
      for (const entry of entries) entry[field] = entries[named[0]][field]
      continue
    }
    let current = null
    for (const entry of entries) {
      if (entry[field]) current = entry[field]
      else if (current) entry[field] = current
    }
  }
  return entries
}
