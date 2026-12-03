/**
 * Runs independent AI classifications with bounded parallelism and a shared
 * wall-clock budget. Items that do not start before the deadline remain on
 * deterministic rules and are represented by null results.
 */
export async function runWithConcurrencyBudget(
  items,
  worker,
  {
    concurrency = 3,
    maxCalls = Number.POSITIVE_INFINITY,
    deadlineAt = Date.now() + 18_000,
    minimumRemainingMs = 8_100,
  } = {},
) {
  const results = Array(items.length).fill(null)
  const limit = Math.max(1, Math.min(4, Math.floor(concurrency) || 1))
  const callLimit = Math.max(0, Math.floor(maxCalls))
  let cursor = 0
  let started = 0
  let completed = 0

  async function runWorker() {
    while (cursor < items.length && started < callLimit) {
      if (Date.now() + minimumRemainingMs >= deadlineAt) return
      const index = cursor++
      started += 1
      try {
        results[index] = await worker(items[index], index)
      } catch {
        results[index] = null
      } finally {
        completed += 1
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runWorker()))
  return {
    results,
    started,
    completed,
    deferred: Math.max(0, items.length - started),
    budgetExpired: Date.now() >= deadlineAt - minimumRemainingMs,
  }
}

export function shouldRequestMerchantSuggestion({
  aiConsent,
  direction,
  hasDirectionCategory,
  hasConfirmedRule,
  hasUserCategorySuggestion,
  hasDeterministicCategory,
  hasCachedSuggestion,
  merchantKey,
}) {
  return aiConsent === true &&
    direction === "expense" &&
    hasDirectionCategory !== true &&
    hasConfirmedRule !== true &&
    hasUserCategorySuggestion !== true &&
    hasDeterministicCategory !== true &&
    hasCachedSuggestion !== true &&
    String(merchantKey || "").trim().length >= 2
}
