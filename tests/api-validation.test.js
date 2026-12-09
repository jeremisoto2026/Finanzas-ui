import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ApiValidationError,
  MAX_MONEY_AMOUNT,
  validateDateOnly,
  validateEnum,
  validateIdempotencyKey,
  validateMoney,
  validateFrequency,
  validateText,
} from '../server/validation.js'

test('validateText normaliza espacios y limita la longitud', () => {
  assert.equal(
    validateText('  Compra   semanal ', {
      field: 'El concepto',
      required: true,
    }),
    'Compra semanal',
  )
  assert.throws(
    () => validateText('x'.repeat(181), { field: 'El concepto' }),
    ApiValidationError,
  )
  assert.throws(
    () => validateText(123, { field: 'El concepto' }),
    ApiValidationError,
  )
  assert.throws(
    () => validateText(' ', { field: 'El concepto', required: true }),
    ApiValidationError,
  )
})

test('validateMoney respeta numeric(14,2) y céntimos', () => {
  assert.equal(validateMoney('12.34'), 12.34)
  assert.equal(validateMoney('0', { allowZero: true }), 0)
  assert.equal(validateMoney(MAX_MONEY_AMOUNT), MAX_MONEY_AMOUNT)
  for (const value of [0, -1, 'abc', '', MAX_MONEY_AMOUNT + 0.01, '1.234']) {
    assert.throws(() => validateMoney(value), ApiValidationError)
  }
  assert.throws(
    () => validateMoney(-0.01, { allowZero: true }),
    ApiValidationError,
  )
})

test('validateDateOnly rechaza fechas inexistentes', () => {
  assert.equal(validateDateOnly('2026-12-03'), '2026-12-03')
  assert.throws(() => validateDateOnly('2026-02-30'), ApiValidationError)
  assert.throws(() => validateDateOnly('03/12/2026'), ApiValidationError)
  assert.equal(validateDateOnly(null, { required: false }), null)
})

test('validateFrequency rejects unknown aliases instead of silently defaulting to monthly', () => {
  assert.equal(validateFrequency('quincenal'), 'biweekly')
  assert.equal(validateFrequency(undefined), 'monthly')
  assert.throws(() => validateFrequency('cada dos meses'), ApiValidationError)
  assert.throws(
    () => validateFrequency('anual', { allowed: ['monthly', 'weekly'] }),
    ApiValidationError,
  )
})

test('validateEnum y validateIdempotencyKey restringen valores externos', () => {
  assert.equal(validateEnum('expense', ['expense', 'income']), 'expense')
  assert.throws(
    () => validateEnum('transfer', ['expense', 'income']),
    ApiValidationError,
  )
  assert.equal(validateIdempotencyKey('capture-123'), 'capture-123')
  assert.throws(
    () => validateIdempotencyKey('x'.repeat(129)),
    ApiValidationError,
  )
  assert.throws(() => validateIdempotencyKey('bad key'), ApiValidationError)
})
