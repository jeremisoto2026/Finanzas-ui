import test from 'node:test'
import assert from 'node:assert/strict'
import {
  runWithConcurrencyBudget,
  shouldRequestMerchantSuggestion,
} from '../supabase/functions/notification-capture-sync/ai-classification-scheduler.js'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test('runs classifications concurrently without exceeding the configured limit', async () => {
  let active = 0
  let maxActive = 0
  let calls = 0
  const result = await runWithConcurrencyBudget(
    [1, 2, 3, 4, 5, 6],
    async (value) => {
      calls += 1
      active += 1
      maxActive = Math.max(maxActive, active)
      await delay(12)
      active -= 1
      return value * 2
    },
    {
      concurrency: 3,
      maxCalls: 6,
      deadlineAt: Date.now() + 2_000,
      minimumRemainingMs: 0,
    },
  )

  assert.equal(calls, 6)
  assert.equal(result.started, 6)
  assert.equal(maxActive, 3)
  assert.deepEqual(result.results, [2, 4, 6, 8, 10, 12])
})

test('does not start new provider calls when the shared time budget is exhausted', async () => {
  let calls = 0
  const result = await runWithConcurrencyBudget(
    [1, 2, 3, 4, 5, 6],
    async (value) => {
      calls += 1
      await delay(35)
      return value
    },
    {
      concurrency: 2,
      maxCalls: 6,
      deadlineAt: Date.now() + 48,
      minimumRemainingMs: 0,
    },
  )

  assert.ok(calls <= 4)
  assert.equal(result.started, calls)
  assert.ok(result.deferred >= 2)
  assert.ok(result.results.slice(calls).every((value) => value === null))
})

test('enforces the per-sync call cap even when many captures are queued', async () => {
  let calls = 0
  const result = await runWithConcurrencyBudget(
    Array.from({ length: 30 }, (_, index) => index),
    async (value) => {
      calls += 1
      return value
    },
    {
      concurrency: 4,
      maxCalls: 5,
      deadlineAt: Date.now() + 2_000,
      minimumRemainingMs: 0,
    },
  )

  assert.equal(calls, 5)
  assert.equal(result.deferred, 25)
})

test('simulated provider fetch is called once per capture, with one fallback only when category is absent', async () => {
  let fetchCalls = 0
  const simulatedFetch = async (result) => {
    fetchCalls += 1
    return { ok: true, json: async () => result }
  }
  async function classifyCapture(analysis, index) {
    await simulatedFetch(analysis)
    const shouldFallback = shouldRequestMerchantSuggestion({
      aiConsent: true,
      direction: analysis.direction,
      hasDirectionCategory: Boolean(analysis.category),
      hasConfirmedRule: false,
      hasUserCategorySuggestion: false,
      hasDeterministicCategory: false,
      hasCachedSuggestion: false,
      merchantKey: 'COMERCIO-' + index,
    })
    if (shouldFallback) await simulatedFetch({ category: 'Otros gastos' })
    return shouldFallback
  }

  const fallbackFlags = await Promise.all([
    classifyCapture({ direction: 'expense', category: 'Alimentación' }, 1),
    classifyCapture({ direction: 'expense', category: null }, 2),
  ])
  assert.deepEqual(fallbackFlags, [false, true])
  assert.equal(fetchCalls, 3)
  assert.equal(
    shouldRequestMerchantSuggestion({
      aiConsent: true,
      direction: 'expense',
      hasDirectionCategory: false,
      hasConfirmedRule: true,
      merchantKey: 'COMERCIO',
    }),
    false,
  )
  assert.equal(
    shouldRequestMerchantSuggestion({
      aiConsent: true,
      direction: 'income',
      hasDirectionCategory: false,
      merchantKey: 'COMERCIO',
    }),
    false,
  )
  assert.equal(
    shouldRequestMerchantSuggestion({
      aiConsent: false,
      direction: 'expense',
      hasDirectionCategory: false,
      merchantKey: 'COMERCIO',
    }),
    false,
  )
})
