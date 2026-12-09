import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAmount } from '../supabase/functions/notification-capture-sync/amount-resolution.js'

test('uses parser cents when parser and AI agree', () => {
  assert.deepEqual(resolveAmount({ parserCents: 1250, aiAmount: 12.5 }), {
    amountCents: 1250,
    suggestedAmountCents: 1250,
    source: 'parser',
    mismatch: false,
    requiresReview: false,
  })
})

test('keeps parser cents and flags disagreement with AI', () => {
  const result = resolveAmount({ parserCents: 1250, aiAmount: 15 })
  assert.equal(result.amountCents, 1250)
  assert.equal(result.suggestedAmountCents, 1500)
  assert.equal(result.source, 'parser')
  assert.equal(result.mismatch, true)
  assert.equal(result.requiresReview, true)
})

test('does not turn an AI-only amount into a registrable amount', () => {
  const result = resolveAmount({ parserCents: null, aiAmount: 15 })
  assert.equal(result.amountCents, null)
  assert.equal(result.suggestedAmountCents, 1500)
  assert.equal(result.source, 'ai')
  assert.equal(result.requiresReview, true)
})

test('returns no amount when neither source has a valid amount', () => {
  const result = resolveAmount({ parserCents: null, aiAmount: null })
  assert.equal(result.amountCents, null)
  assert.equal(result.suggestedAmountCents, null)
  assert.equal(result.source, 'none')
  assert.equal(result.requiresReview, true)
})

test('no compara importes de la IA y del parser en monedas distintas', () => {
  const result = resolveAmount({
    parserCents: 1250,
    aiAmount: 11.4,
    parserCurrency: 'USD',
    aiCurrency: 'EUR',
  })
  assert.equal(result.amountCents, 1250)
  assert.equal(result.mismatch, false)
  assert.equal(result.requiresReview, false)
  assert.equal(result.suggestedAmountCents, null)
})

test('sigue marcando la discrepancia si las dos monedas coinciden', () => {
  const result = resolveAmount({
    parserCents: 1250,
    aiAmount: 15,
    parserCurrency: 'usd',
    aiCurrency: 'USD',
  })
  assert.equal(result.mismatch, true)
  assert.equal(result.suggestedAmountCents, 1500)
})
