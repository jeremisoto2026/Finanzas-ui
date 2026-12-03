import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createAiBudget,
  runBoundedAiBatch,
  shouldRequestMerchantSuggestion,
  uniqueMerchantSuggestionJobs,
} from '../supabase/functions/notification-capture-sync/ai-batch.js'

test('AI batch runs concurrently within the configured maximum', async () => {
  const budget = createAiBudget({ budgetMs: 1_000, maxCalls: 20 })
  let active = 0
  let maxActive = 0
  const results = await runBoundedAiBatch(
    Array.from({ length: 10 }, (_, index) => index),
    async (value) => {
      active += 1
      maxActive = Math.max(maxActive, active)
      await new Promise((resolve) => setTimeout(resolve, 12))
      active -= 1
      return value * 2
    },
    { budget, concurrency: 3 },
  )
  assert.deepEqual(results, Array.from({ length: 10 }, (_, index) => index * 2))
  assert.equal(maxActive, 3)
  assert.equal(budget.used, 10)
})

test('AI batch stops when the total time budget expires', async () => {
  const started = Date.now()
  const budget = createAiBudget({ budgetMs: 250, maxCalls: 20, minCallWindowMs: 20 })
  let calls = 0
  const results = await runBoundedAiBatch(
    Array.from({ length: 20 }, (_, index) => index),
    async (_value, { timeoutMs }) => {
      calls += 1
      await new Promise((resolve) => setTimeout(resolve, timeoutMs + 10))
      return 'late'
    },
    { budget, concurrency: 3 },
  )
  assert.ok(Date.now() - started < 500)
  assert.equal(calls, 3)
  assert.equal(results.every((result) => result === null), true)
  assert.equal(budget.remainingMs, 0)
})

test('merchant fallback is skipped when notification AI already supplies an allowed category', () => {
  assert.equal(shouldRequestMerchantSuggestion({
    hasConsent: true,
    direction: 'expense',
    notificationCategoryId: 'food',
    savedRuleCategoryId: null,
    deviceCategoryId: null,
    deterministicCategoryId: null,
    cachedSuggestionCategoryId: null,
  }), false)
})

test('merchant fallback is available only for unresolved expense categories with consent', () => {
  assert.equal(shouldRequestMerchantSuggestion({
    hasConsent: true,
    direction: 'expense',
    notificationCategoryId: null,
    savedRuleCategoryId: null,
    deviceCategoryId: null,
    deterministicCategoryId: null,
    cachedSuggestionCategoryId: null,
  }), true)
  assert.equal(shouldRequestMerchantSuggestion({
    hasConsent: false,
    direction: 'expense',
  }), false)
  assert.equal(shouldRequestMerchantSuggestion({
    hasConsent: true,
    direction: 'income',
  }), false)
  assert.equal(shouldRequestMerchantSuggestion({
    hasConsent: true,
    direction: null,
  }), false)
  assert.equal(shouldRequestMerchantSuggestion({
    hasConsent: true,
    direction: 'unknown',
  }), false)
})


test('one merchant suggestion request is shared by duplicate captures in the same batch', () => {
  const jobs = uniqueMerchantSuggestionJobs([
    { captureId: 'one', merchantKey: 'MERCADONA', merchant: 'Mercadona' },
    { captureId: 'two', merchantKey: 'MERCADONA', merchant: 'Mercadona' },
    { captureId: 'three', merchantKey: 'FARMACIA', merchant: 'Farmacia' },
  ])
  assert.deepEqual(jobs, [
    { merchantKey: 'MERCADONA', merchant: 'Mercadona', captureIds: ['one', 'two'] },
    { merchantKey: 'FARMACIA', merchant: 'Farmacia', captureIds: ['three'] },
  ])
})
