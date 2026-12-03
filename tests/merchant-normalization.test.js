import test from 'node:test'
import assert from 'node:assert/strict'
import { merchantKeyFromName } from '../src/lib/merchant-classifier.js'
import { normalizeMerchantKey } from '../supabase/functions/notification-capture-sync/normalize-merchant-key.js'

import cases from './fixtures/notifications/merchant-normalization.json' with { type: 'json' }

test('JS merchant key and Edge normalization pass the shared cross-platform corpus', () => {
  for (const item of cases) {
    assert.equal(merchantKeyFromName(item.input), item.expected, item.input)
    assert.equal(normalizeMerchantKey(item.input), item.expected, item.input)
  }
})
