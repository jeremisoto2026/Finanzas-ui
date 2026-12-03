import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAmount } from '../supabase/functions/notification-capture-sync/amount-resolution.js'

test('parser amount wins when it matches the AI suggestion', () => {
  assert.deepEqual(resolveAmount({ parserCents: 1250, aiAmount: 12.5 }), {
    amountCents: 1250,
    source: 'parser',
    mismatch: false,
    requiresManualConfirmation: false,
  })
})

test('parser amount wins and records a mismatch when AI disagrees', () => {
  assert.deepEqual(resolveAmount({ parserCents: 1250, aiAmount: 14.99 }), {
    amountCents: 1250,
    source: 'parser',
    mismatch: true,
    requiresManualConfirmation: false,
  })
})

test('AI-only amount is a suggestion that requires explicit user confirmation', () => {
  assert.deepEqual(resolveAmount({ parserCents: null, aiAmount: 7.4 }), {
    amountCents: 740,
    source: 'ai',
    mismatch: false,
    requiresManualConfirmation: true,
  })
})

test('missing parser and AI amount stays unknown', () => {
  assert.deepEqual(resolveAmount({ parserCents: null, aiAmount: null }), {
    amountCents: null,
    source: 'unknown',
    mismatch: false,
    requiresManualConfirmation: true,
  })
})
