import test from 'node:test'
import assert from 'node:assert/strict'
import {
  appendNote,
  foreignCurrencyWarning,
  isForeignCurrency,
  needsAccountCurrencyAmount,
  originalAmountNote,
  reviewAmountValue,
} from '../src/lib/foreign-currency-review.js'

test('un pago en euros en cuenta en euros no cambia nada', () => {
  assert.equal(isForeignCurrency('EUR', 'EUR'), false)
  assert.equal(isForeignCurrency(undefined, undefined), false)
  assert.equal(
    foreignCurrencyWarning({ amount: 12.5, currencyCode: 'EUR' }),
    null,
  )
  assert.equal(originalAmountNote({ amount: 12.5, currencyCode: 'EUR' }), null)
  assert.equal(reviewAmountValue({ amount: 12.5, currencyCode: 'EUR' }), '12.5')
  assert.equal(
    reviewAmountValue({ selection: '10', amount: 12.5, currencyCode: 'EUR' }),
    '10',
  )
  assert.equal(needsAccountCurrencyAmount({ currencyCode: 'EUR' }), false)
})

test('un pago en USD avisa de la moneda de la cuenta', () => {
  const warning = foreignCurrencyWarning({
    amount: 12.5,
    currencyCode: 'usd',
    accountCurrency: 'EUR',
  })
  assert.match(
    warning,
    /^Pago en USD \(12,50\s?US\$\)\. Tu cuenta está en EUR\./,
  )
  const income = foreignCurrencyWarning({
    kind: 'income',
    amount: 8,
    currencyCode: 'GBP',
  })
  assert.match(
    income,
    /^Ingreso en GBP \(8,00\s?GBP\)\. Tu cuenta está en EUR\./,
  )
})

test('no rellena el importe extranjero y bloquea la confirmación hasta escribir el importe en euros', () => {
  assert.equal(reviewAmountValue({ amount: 12.5, currencyCode: 'USD' }), '')
  assert.equal(needsAccountCurrencyAmount({ currencyCode: 'USD' }), true)
  assert.equal(
    needsAccountCurrencyAmount({ selection: '  ', currencyCode: 'USD' }),
    true,
  )
  assert.equal(
    needsAccountCurrencyAmount({ selection: '11,40', currencyCode: 'USD' }),
    false,
  )
  assert.equal(
    reviewAmountValue({
      selection: '11,40',
      amount: 12.5,
      currencyCode: 'USD',
    }),
    '11,40',
  )
})

test('guarda el importe original como nota del movimiento', () => {
  assert.equal(
    originalAmountNote({ amount: 12.5, currencyCode: 'USD' }),
    'Original: 12,50 USD',
  )
  assert.equal(
    originalAmountNote({ amount: 1234.56, currencyCode: 'GBP' }),
    'Original: 1234,56 GBP',
  )
  assert.equal(originalAmountNote({ amount: null, currencyCode: 'USD' }), null)
  assert.equal(
    appendNote('Entrada de dinero detectada', 'Original: 12,50 USD'),
    'Entrada de dinero detectada · Original: 12,50 USD',
  )
  assert.equal(appendNote('Motivo', null), 'Motivo')
  assert.equal(appendNote('', null), null)
})
