export function createAiBudget({
  budgetMs = 12_000,
  maxCalls = 20,
  minCallWindowMs = 250,
  now = () => Date.now(),
} = {}) {
  const deadline = now() + Math.max(0, budgetMs)
  const minimumWindow = Number.isFinite(minCallWindowMs)
    ? Math.max(0, minCallWindowMs)
    : 250
  let used = 0

  return {
    claim() {
      if (used >= maxCalls) return 0
      const remaining = deadline - now()
      if (remaining <= minimumWindow) return 0
      used += 1
      return Math.min(8_000, Math.max(1, Math.floor(remaining)))
    },
    get used() {
      return used
    },
    get remainingCalls() {
      return Math.max(0, maxCalls - used)
    },
    get remainingMs() {
      return Math.max(0, deadline - now())
    },
  }
}

export async function runBoundedAiBatch(items, classify, {
  budget,
  concurrency = 3,
} = {}) {
  const results = new Array(items.length).fill(null)
  let nextIndex = 0

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex++
      const timeoutMs = budget?.claim?.() || 0
      if (timeoutMs <= 0) return

      let timeoutId
      try {
        results[index] = await Promise.race([
          Promise.resolve(classify(items[index], { timeoutMs })),
          new Promise((resolve) => {
            timeoutId = setTimeout(() => resolve(null), timeoutMs)
          }),
        ])
      } catch {
        results[index] = null
      } finally {
        if (timeoutId) clearTimeout(timeoutId)
      }
    }
  }

  const workerCount = Math.max(0, Math.min(
    Number.isInteger(concurrency) && concurrency > 0 ? concurrency : 3,
    items.length,
  ))
  await Promise.all(Array.from({ length: workerCount }, () => worker()))
  return results
}

export function shouldRequestMerchantSuggestion({
  hasConsent,
  direction,
  notificationCategoryId,
  savedRuleCategoryId,
  deviceCategoryId,
  deterministicCategoryId,
  cachedSuggestionCategoryId,
}) {
  return hasConsent === true &&
    direction === 'expense' &&
    !notificationCategoryId &&
    !savedRuleCategoryId &&
    !deviceCategoryId &&
    !deterministicCategoryId &&
    !cachedSuggestionCategoryId
}


export function uniqueMerchantSuggestionJobs(items) {
  const grouped = new Map()
  for (const item of items) {
    const key = String(item.merchantKey || '')
    if (!key) continue
    const existing = grouped.get(key)
    if (existing) {
      if (!existing.captureIds.includes(item.captureId)) existing.captureIds.push(item.captureId)
      continue
    }
    grouped.set(key, {
      merchantKey: key,
      merchant: item.merchant,
      captureIds: [item.captureId],
    })
  }
  return [...grouped.values()]
}
