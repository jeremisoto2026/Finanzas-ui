import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { merchantKeyFromName } from '../src/lib/merchant-classifier.js'
import { normalizeMerchantKey } from '../src/lib/merchant-normalizer.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const cases = JSON.parse(
  readFileSync(
    resolve(
      root,
      'android/app/src/test/resources/merchant-normalization-cases.json',
    ),
    'utf8',
  ),
)

test('application JS and Edge TypeScript share the same merchant normalization corpus', () => {
  for (const item of cases) {
    assert.equal(merchantKeyFromName(item.input), item.expected, item.input)
    assert.equal(normalizeMerchantKey(item.input), item.expected, item.input)
  }
})
