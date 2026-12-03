import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { merchantKeyFromName } from '../src/lib/merchant-classifier.js'
import { normalizeMerchantKey } from '../supabase/functions/notification-capture-sync/normalize-merchant-key.js'

const cases = JSON.parse(await readFile(new URL('./fixtures/notifications/merchant-normalization.json', import.meta.url), 'utf8'))

test('JS merchant key and Edge normalization pass the shared cross-platform corpus', () => {
  for (const item of cases) {
    assert.equal(merchantKeyFromName(item.input), item.expected, item.input)
    assert.equal(normalizeMerchantKey(item.input), item.expected, item.input)
  }
})
