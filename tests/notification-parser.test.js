import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePaymentNotification } from '../src/lib/notification-parser.js'

const categories = ['Alimentación', 'Otros']

const revolutNotification = {
  sourceApp: 'revolut',
  title: 'Supermercado Altet',
  text: 'Has pagado 2,50 € en Supermercado Altet\n⚒️\n⚠️ Saldo del Pocket EUR: 0,34 €',
  occurredAt: '2026-11-17T22:42:00.000Z',
}

test('lee el aviso de Revolut y no confunde el saldo del Pocket con otro gasto', () => {
  const parsed = parsePaymentNotification(revolutNotification, categories)
  assert.equal(parsed.isPayment, true)
  assert.equal(parsed.amount, 2.5)
  assert.equal(parsed.merchant, 'Supermercado Altet')
  assert.equal(parsed.categorySuggestion, 'Alimentación')
  assert.equal(parsed.accountLabel, 'Revolut')
})

test('BBVA identifica el banco emisor sin depender de Google Wallet', () => {
  const parsed = parsePaymentNotification({
    sourceApp: 'bbva',
    title: 'BBVA',
    text: 'Compra realizada: 25,80 € en Mercadona',
    occurredAt: '2026-11-18T17:42:00.000Z',
  }, categories)
  assert.equal(parsed.isPayment, true)
  assert.equal(parsed.accountLabel, 'BBVA')
  assert.equal(parsed.merchant, 'Mercadona')
  assert.equal(parsed.amount, 25.8)
})

test('Google Wallet está excluida del parser y no genera una captura', () => {
  const parsed = parsePaymentNotification({
    sourceApp: 'google_wallet',
    title: 'Mercadona',
    text: '25,80 € con una tarjeta bancaria',
    occurredAt: '2026-11-18T17:42:00.000Z',
  }, categories)
  assert.equal(parsed.isPayment, false)
  assert.equal(parsed.reason, 'Aplicación no admitida.')
})
