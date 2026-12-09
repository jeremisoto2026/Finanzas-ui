import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isCashAccount,
  normalizeAccountType,
} from '../src/lib/account-types.js'

test('reconoce el tipo efectivo aunque llegue con mayúsculas, espacios o etiqueta en español', () => {
  for (const value of [
    'cash',
    'CASH',
    ' cash ',
    'Efectivo',
    ' EFECTIVO ',
    'cuenta efectivo',
  ]) {
    assert.equal(normalizeAccountType(value), 'cash', value)
  }
})

test('la detección de efectivo acepta los nombres de campo del cliente y de Supabase', () => {
  assert.equal(isCashAccount({ accountType: 'Efectivo' }), true)
  assert.equal(isCashAccount({ account_type: ' CASH ' }), true)
  assert.equal(isCashAccount({ accountType: 'bank' }), false)
  assert.equal(isCashAccount({ accountType: 'digital_wallet' }), false)
})
