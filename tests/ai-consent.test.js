import test from 'node:test'
import assert from 'node:assert/strict'
import { hasAiProcessingConsent } from '../supabase/functions/_shared/ai-consent.js'

test('external AI is allowed only after an explicit boolean consent', () => {
  assert.equal(hasAiProcessingConsent({ ai_processing_consent: true }), true)
  assert.equal(hasAiProcessingConsent({ ai_processing_consent: false }), false)
  assert.equal(hasAiProcessingConsent({ ai_processing_consent: 'true' }), false)
  assert.equal(hasAiProcessingConsent({ ai_processing_consent: 1 }), false)
  assert.equal(hasAiProcessingConsent(null), false)
  assert.equal(hasAiProcessingConsent(undefined), false)
})
