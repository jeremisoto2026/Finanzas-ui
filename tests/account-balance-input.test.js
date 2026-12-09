import test from 'node:test'
import assert from 'node:assert/strict'
import {
  accountBalanceNeedsUpdate,
  formatAccountBalanceInput,
  parseAccountBalance,
} from '../src/lib/account-balance-input.js'

test('accepts Spanish and international euro balance formats', () => {
  assert.equal(parseAccountBalance('310'), 310)
  assert.equal(parseAccountBalance('310,50'), 310.5)
  assert.equal(parseAccountBalance('310.50'), 310.5)
  assert.equal(parseAccountBalance('1.234,56'), 1234.56)
  assert.equal(parseAccountBalance('1,234.56'), 1234.56)
  assert.equal(parseAccountBalance('1.234'), 1234)
  assert.equal(parseAccountBalance('1,234'), 1234)
  assert.equal(parseAccountBalance('12,345'), 12345)
  assert.equal(parseAccountBalance('-25,30'), -25.3)
  assert.equal(parseAccountBalance(' 1 234,56 € '), 1234.56)
})

test('rejects blank and malformed account balances and values outside the API limit', () => {
  for (const value of [
    '',
    ' ',
    null,
    undefined,
    'abc',
    '12,34,567',
    '1.2.3',
    '--5',
    '9999999999999',
  ]) {
    assert.equal(parseAccountBalance(value), null, String(value))
  }
})

test('formats the current account amount for an editable Spanish input', () => {
  assert.equal(formatAccountBalanceInput(1234.5), '1234,50')
  assert.equal(formatAccountBalanceInput(-25.3), '-25,30')
  assert.equal(formatAccountBalanceInput('invalid'), '')
})

test('does not request a balance adjustment when the amount is unchanged to cents', () => {
  assert.equal(accountBalanceNeedsUpdate(310.001, 310), false)
  assert.equal(accountBalanceNeedsUpdate(310, 310.01), true)
  assert.equal(accountBalanceNeedsUpdate(-25.3, -25.3), false)
})
