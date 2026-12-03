const normalizeSignal = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('es')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim()
  .replace(/\s+/g, ' ')

/**
 * Reads only the literal direction expressed by a bank notice.
 * It never tries to infer whether source and destination accounts belong
 * to the same person, and never returns an internal-transfer direction.
 */
export function classifyLiteralBankMovementDirection(raw) {
  const value = normalizeSignal(raw)
  if (!value) return null

  const incoming = /\b(?:has recibido|te ha enviado|te han enviado|transferencia recibida|bizum recibido|recibido de|recibida de)\b/.test(value)
  const outgoing = /\b(?:has enviado|has transferido|transferencia enviada|transferencia emitida|bizum enviado|enviaste)\b/.test(value)

  if (incoming === outgoing) return null
  return incoming ? 'income' : 'expense'
}

/**
 * The Lab exposes only income, expense, or unknown. Legacy/model values such
 * as "transfer" are deliberately degraded to unknown.
 */
export function normalizeAiLabDirection(value) {
  return ['income', 'expense', 'unknown'].includes(value) ? value : 'unknown'
}
