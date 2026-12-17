// Todo lo que devuelve la IA del dictado se trata como dato no confiable: solo se
// aceptan importes que aparecen en la frase, fechas razonables, y categorías y cuentas
// que el usuario ya tiene. Lo demás se descarta.

export const MAX_TEXT_LENGTH = 400
export const MAX_ENTRIES = 10
const METHODS = new Set(['Tarjeta', 'Transferencia', 'Bizum', 'Efectivo'])

const fold = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

function dayNumber(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return null
  const time = Date.parse(value + 'T00:00:00Z')
  if (!Number.isFinite(time)) return null
  // Rechaza fechas que Date «corrige» (31 de febrero).
  if (new Date(time).toISOString().slice(0, 10) !== value) return null
  return Math.round(time / 86_400_000)
}

/** Importes que aparecen escritos en la frase, en céntimos. */
export function amountsInText(text) {
  const found = new Set()
  const pattern = /\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?/g
  for (const match of String(text || '').matchAll(pattern)) {
    let raw = match[0]
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(raw))
      raw = raw.replace(/\./g, '').replace(',', '.')
    else raw = raw.replace(',', '.')
    const value = Number(raw)
    if (Number.isFinite(value) && value > 0) found.add(Math.round(value * 100))
  }
  return found
}

function cleanConcept(value) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 5)
    .join(' ')
    .slice(0, 40)
  return text ? text.charAt(0).toLocaleUpperCase('es') + text.slice(1) : ''
}

/**
 * Valida la respuesta del modelo. `context` trae la frase, el día de hoy, el tipo
 * (gasto o ingreso) y los nombres de categoría e id de cuenta permitidos.
 */
export function sanitizeVoiceEntries(
  raw,
  { text, today, kind = 'expense', categories = [], accountIds = [] },
) {
  const todayDay = dayNumber(today)
  const list = Array.isArray(raw?.entries)
    ? raw.entries.slice(0, MAX_ENTRIES)
    : []
  const allowedCategories = new Map(
    categories.map((name) => [fold(name), name]),
  )
  const allowedAccounts = new Set(accountIds.map(String))
  const spokenAmounts = amountsInText(text)
  const entries = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const amount = Number(String(item.amount ?? '').replace(',', '.'))
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) continue
    const cents = Math.round(amount * 100)
    // La IA no puede inventar importes: tienen que estar en la frase.
    if (!spokenAmounts.has(cents)) continue
    const day = dayNumber(item.date)
    const fecha =
      day !== null &&
      todayDay !== null &&
      day <= todayDay &&
      day >= todayDay - 366
        ? item.date
        : null
    const categoria = allowedCategories.get(fold(item.category)) || null
    const cuentaId = allowedAccounts.has(String(item.account_id ?? ''))
      ? String(item.account_id)
      : null
    const metodo =
      kind === 'expense' && METHODS.has(item.payment_method)
        ? item.payment_method
        : null
    entries.push({
      monto: cents / 100,
      concepto: cleanConcept(item.concept),
      fecha,
      cuentaId,
      categoria,
      metodo,
    })
  }
  return entries
}
