function toCents(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric <= 0) return null
  const cents = Math.round((numeric + Number.EPSILON) * 100)
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

/**
 * The deterministic parser always wins. AI-only amounts remain suggestions
 * and must be typed/confirmed by the user before the UI can register them.
 */
export function resolveAmount({ parserCents, aiAmount }) {
  const parsed = Number.isSafeInteger(parserCents) && parserCents > 0 ? parserCents : null
  const suggested = toCents(aiAmount)
  if (parsed !== null) {
    return {
      amountCents: parsed,
      source: 'parser',
      mismatch: suggested !== null && suggested !== parsed,
      requiresManualConfirmation: false,
    }
  }
  if (suggested !== null) {
    return {
      amountCents: suggested,
      source: 'ai',
      mismatch: false,
      requiresManualConfirmation: true,
    }
  }
  return {
    amountCents: null,
    source: 'unknown',
    mismatch: false,
    requiresManualConfirmation: true,
  }
}
