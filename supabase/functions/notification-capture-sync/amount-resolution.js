/**
 * The on-device parser is authoritative for persisted amounts.
 * AI amounts are advisory only and cannot replace a deterministic amount.
 * Amounts are only compared when both sides use the same currency: a USD
 * amount and its EUR equivalent are not a mismatch.
 */
function normalizedCurrency(value) {
  const code = String(value || "").trim().toUpperCase()
  return /^[A-Z]{3}$/.test(code) ? code : null
}

export function resolveAmount({ parserCents, aiAmount, parserCurrency, aiCurrency }) {
  const validParser = Number.isSafeInteger(parserCents) && parserCents > 0
  const parsedAiCents = aiAmount == null ? null : Math.round(Number(aiAmount) * 100)
  const validAi = Number.isSafeInteger(parsedAiCents) && parsedAiCents > 0
  const parserCode = normalizedCurrency(parserCurrency)
  const aiCode = normalizedCurrency(aiCurrency)
  const comparable = !parserCode || !aiCode || parserCode === aiCode
  if (validParser) {
    const mismatch = validAi && comparable && parsedAiCents !== parserCents
    return {
      amountCents: parserCents,
      suggestedAmountCents: validAi && comparable ? parsedAiCents : null,
      source: "parser",
      mismatch,
      requiresReview: mismatch,
    }
  }
  return {
    amountCents: null,
    suggestedAmountCents: validAi ? parsedAiCents : null,
    source: validAi ? "ai" : "none",
    mismatch: false,
    requiresReview: true,
  }
}
