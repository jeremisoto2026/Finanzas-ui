import test from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyBankNotificationWithCloudflare,
  classifyUnknownMerchantWithCloudflare,
} from '../supabase/functions/notification-capture-sync/finance-ai.js'
import { shouldRequestMerchantSuggestion } from '../supabase/functions/notification-capture-sync/ai-classification-scheduler.js'

function installProviderMock(t, replies, delayMs = 0) {
  const previousFetch = globalThis.fetch
  const previousDeno = globalThis.Deno
  let calls = 0
  globalThis.Deno = {
    env: {
      get: (name) =>
        ({
          CLOUDFLARE_ACCOUNT_ID: 'test-account',
          CLOUDFLARE_API_TOKEN: 'test-token',
        })[name],
    },
  }
  globalThis.fetch = async (_url, options) => {
    calls += 1
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
    const reply = replies[Math.min(calls - 1, replies.length - 1)]
    return new Response(
      JSON.stringify({
        result: { response: JSON.stringify(reply) },
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    )
  }
  t.after(() => {
    globalThis.fetch = previousFetch
    if (previousDeno === undefined) delete globalThis.Deno
    else globalThis.Deno = previousDeno
  })
  return () => calls
}

test('notification category prevents a second merchant AI fetch', async (t) => {
  const getCalls = installProviderMock(t, [
    {
      direction: 'expense',
      amount: 12.5,
      currency: 'EUR',
      merchant: 'Mercadona',
      description: 'Mercadona',
      counterparty: null,
      category: 'Alimentación',
      confidence: 0.9,
      evidence: 'Compra realizada 12,50 EUR',
    },
    { category: 'Alimentación', confidence: 0.8, evidence: 'Mercadona' },
  ])
  const analysis = await classifyBankNotificationWithCloudflare({
    notificationText: 'Compra realizada 12,50 EUR en MERCADONA',
    expenseCategories: [{ name: 'Alimentación' }],
    incomeCategories: [],
  })
  const shouldFallback = shouldRequestMerchantSuggestion({
    aiConsent: true,
    direction: analysis.direction,
    hasDirectionCategory: Boolean(analysis.category),
    hasConfirmedRule: false,
    hasUserCategorySuggestion: false,
    hasDeterministicCategory: false,
    hasCachedSuggestion: false,
    merchantKey: 'mercadona',
  })
  if (shouldFallback) {
    await classifyUnknownMerchantWithCloudflare({
      merchant: 'Mercadona',
      categories: [{ name: 'Alimentación' }],
    })
  }
  assert.equal(analysis.category, 'Alimentación')
  assert.equal(shouldFallback, false)
  assert.equal(getCalls(), 1)
})

test('merchant fallback makes a second fetch only when notification AI has no category', async (t) => {
  const getCalls = installProviderMock(t, [
    {
      direction: 'expense',
      amount: 12.5,
      currency: 'EUR',
      merchant: 'Tienda desconocida',
      description: 'Tienda desconocida',
      counterparty: null,
      category: null,
      confidence: 0.9,
      evidence: 'Compra realizada 12,50 EUR',
    },
    {
      category: 'Alimentación',
      confidence: 0.8,
      evidence: 'Tienda desconocida',
    },
  ])
  const analysis = await classifyBankNotificationWithCloudflare({
    notificationText: 'Compra realizada 12,50 EUR en TIENDA DESCONOCIDA',
    expenseCategories: [{ name: 'Alimentación' }],
    incomeCategories: [],
  })
  const shouldFallback = shouldRequestMerchantSuggestion({
    aiConsent: true,
    direction: analysis.direction,
    hasDirectionCategory: Boolean(analysis.category),
    hasConfirmedRule: false,
    hasUserCategorySuggestion: false,
    hasDeterministicCategory: false,
    hasCachedSuggestion: false,
    merchantKey: 'mercadona',
  })
  assert.equal(shouldFallback, true)
  const suggestion = await classifyUnknownMerchantWithCloudflare({
    merchant: 'Tienda desconocida',
    categories: [{ name: 'Alimentación' }],
  })
  assert.equal(suggestion.category, 'Alimentación')
  assert.equal(getCalls(), 2)
})
