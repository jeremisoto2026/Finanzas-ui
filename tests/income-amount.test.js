import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePositiveIncomeAmount } from '../src/lib/income-amount.js'

test('accepts positive euro amounts with dot or comma decimals', () => {
  assert.equal(parsePositiveIncomeAmount('310'), 310)
  assert.equal(parsePositiveIncomeAmount('310.50'), 310.5)
  assert.equal(parsePositiveIncomeAmount('310,50'), 310.5)
  assert.equal(parsePositiveIncomeAmount(' 1 234,56 '), 1234.56)
})

test('rejects blank, zero, negative and malformed income amounts', () => {
  for (const value of [
    '',
    ' ',
    null,
    undefined,
    '0',
    '0,00',
    '-5',
    '12,345',
    'abc',
    '1.2.3',
  ]) {
    assert.equal(parsePositiveIncomeAmount(value), null, String(value))
  }
})

test('rounds floating point values to cents', () => {
  assert.equal(parsePositiveIncomeAmount('0,10'), 0.1)
  assert.equal(parsePositiveIncomeAmount('0,01'), 0.01)
})
