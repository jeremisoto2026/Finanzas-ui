import test from 'node:test'
import assert from 'node:assert/strict'
import {
  methodsForAccount,
  pickMethodForAccount,
} from '../src/lib/payment-methods.js'

test('el efectivo y las tarjetas solo tienen un método posible', () => {
  assert.deepEqual(methodsForAccount({ accountType: 'cash' }), ['Efectivo'])
  assert.deepEqual(methodsForAccount({ accountType: 'Efectivo' }), ['Efectivo'])
  assert.deepEqual(methodsForAccount({ accountType: 'credit_card' }), [
    'Tarjeta',
  ])
  assert.deepEqual(methodsForAccount({ accountType: 'cash' }, 'income'), [
    'Efectivo',
  ])
})

test('una cuenta bancaria no ofrece efectivo en gastos', () => {
  assert.deepEqual(methodsForAccount({ accountType: 'bank' }), [
    'Tarjeta',
    'Transferencia',
    'Bizum',
  ])
  assert.deepEqual(methodsForAccount({ accountType: 'bank' }, 'income'), [
    'Transferencia',
    'Bizum',
    'Ingreso en cajero',
  ])
  assert.deepEqual(methodsForAccount(null).length, 4)
})

test('propone el último método usado si vale para la cuenta', () => {
  const bank = { accountType: 'bank' }
  assert.equal(pickMethodForAccount(bank, 'expense', 'Bizum'), 'Bizum')
  assert.equal(pickMethodForAccount(bank, 'expense', 'Efectivo'), 'Tarjeta')
  assert.equal(
    pickMethodForAccount({ accountType: 'cash' }, 'expense', 'Tarjeta'),
    'Efectivo',
  )
})
