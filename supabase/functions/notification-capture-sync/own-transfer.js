/**
 * Deterministic, AI-free hint for movements between the user's own accounts.
 * It never pairs, posts or discards anything: the review only asks
 * "¿Es un traspaso entre tus cuentas?" so the user can discard the capture or
 * record it in Transferencias. Generic wording such as "transferencia a tu
 * cuenta" is deliberately not used because someone else can send money to
 * your account with exactly that wording.
 */
const OWN_TRANSFER_PATTERNS = [
  /\btraspas(?:o|os|ado|ada)\b/i,
  /\bentre\s+(?:tus|mis|sus)\s+(?:propias\s+)?cuentas\b/i,
  /\bentre\s+cuentas(?:\s+propias)?\b/i,
  /\bcuentas?\s+propias?\b/i,
  /\ba\s+(?:tu|otra\s+de\s+tus)\s+(?:otra\s+)?cuenta\s+(?:de\s+ahorro|ahorro|propia)\b/i,
  /\b(?:to|from)\s+your\s+(?:own|other)\s+account\b/i,
  /\bbetween\s+(?:your\s+|own\s+)?accounts\b/i,
]

export function looksLikeOwnAccountTransfer(text) {
  const value = String(text ?? '').slice(0, 4_000)
  if (!value.trim()) return false
  return OWN_TRANSFER_PATTERNS.some((pattern) => pattern.test(value))
}
