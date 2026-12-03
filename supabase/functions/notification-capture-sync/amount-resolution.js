/**
 * The on-device parser is authoritative for persisted amounts.
 * AI amounts are advisory only and cannot replace a deterministic amount.
 */
export function resolveAmount({ parserCents, aiAmount }) {
  const validParser = Number.isSafeInteger(parserCents) && parserCents > 0
  const parsedAiCents = aiAmount == null ? null : Math.round(Number(aiAmount) * 100)
  const validAi = Number.isSafeInteger(parsedAiCents) && parsedAiCents > 0
  if (validParser) {
    return {
      amountCents: parserCents,
      suggestedAmountCents: validAi ? parsedAiCents : null,
      source: "parser",
      mismatch: validAi && parsedAiCents !== parserCents,
      requiresReview: validAi && parsedAiCents !== parserCents,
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
