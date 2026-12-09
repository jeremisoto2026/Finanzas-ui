import test from 'node:test'
import assert from 'node:assert/strict'
import {
  accountCurrencyMatches,
  parseCaptureCurrency,
} from '../supabase/functions/notification-capture-sync/capture-currency.js'

test('acepta monedas ISO y usa EUR cuando el APK antiguo no la envía', () => {
  assert.equal(parseCaptureCurrency(undefined), 'EUR')
  assert.equal(parseCaptureCurrency(''), 'EUR')
  assert.equal(parseCaptureCurrency(' usd '), 'USD')
  assert.equal(parseCaptureCurrency('GBP'), 'GBP')
})

test('rechaza monedas que no son un código ISO de tres letras', () => {
  assert.throws(
    () => parseCaptureCurrency('$'),
    /moneda del movimiento no es válida/,
  )
  assert.throws(() => parseCaptureCurrency('EURO'), /moneda/)
})

test('compara la moneda de la cuenta sin distinguir mayúsculas', () => {
  assert.equal(accountCurrencyMatches({ currency_code: 'eur' }, 'EUR'), true)
  assert.equal(accountCurrencyMatches({}, 'EUR'), true)
  assert.equal(accountCurrencyMatches({ currency_code: 'EUR' }, 'USD'), false)
})
