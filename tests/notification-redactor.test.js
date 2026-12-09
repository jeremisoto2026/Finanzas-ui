import test from 'node:test'
import assert from 'node:assert/strict'
import { redactNotificationText } from '../supabase/functions/notification-capture-sync/notification-redactor.js'
import redactionCases from '../android/app/src/test/resources/notification-redaction-cases.json' with { type: 'json' }

test('redacts IBAN, card, phone, email and long numeric identifiers while keeping transaction amount', () => {
  const output = redactNotificationText(
    'Compra 12,50 EUR. IBAN ES9121000418450200051332. Tarjeta 4111 1111 1111 1111. Tel +34 612 345 678. user@example.com. Ref 1234567890',
  )
  for (const secret of [
    'ES9121000418450200051332',
    '4111 1111 1111 1111',
    '612 345 678',
    'user@example.com',
    '1234567890',
  ]) {
    assert.equal(output.includes(secret), false)
  }
  assert.match(output, /12,50 EUR/)
  assert.match(output, /\[CUENTA\]/)
  assert.match(output, /\[TARJETA\]/)
  assert.match(output, /\[TELÉFONO\]/)
  assert.match(output, /\[EMAIL\]/)
})

test('removes balance-only lines and masks clear transfer counterparties without removing direction verbs', () => {
  const output = redactNotificationText(
    'Ana te ha enviado 25,00 EUR por Bizum\nSaldo disponible: 425,00 EUR',
  )
  assert.match(output, /\[PERSONA\] te ha enviado/i)
  assert.match(output, /25,00 EUR/)
  assert.equal(/Ana|Saldo disponible|425,00/.test(output), false)
  const outgoing = redactNotificationText(
    'Has enviado un Bizum a Juan Pérez de 10,00 EUR',
  )
  assert.match(outgoing, /Has enviado/i)
  assert.equal(outgoing.includes('Juan'), false)
  assert.match(outgoing, /10,00 EUR/)
})

test('supports the explicit opt-out for name masking without disabling identifier redaction', () => {
  const output = redactNotificationText(
    'Ana te ha enviado 25,00 EUR por Bizum. IBAN ES9121000418450200051332',
    { redactPeople: false },
  )
  assert.match(output, /Ana/)
  assert.match(output, /te ha enviado/)
  assert.match(output, /25,00 EUR/)
  assert.equal(output.includes('ES9121000418450200051332'), false)
})

test('handles empty and oversized input safely', () => {
  assert.equal(redactNotificationText(null), '')
  assert.ok(redactNotificationText('x'.repeat(5000)).length <= 4000)
})

test('JavaScript and Kotlin use the same notification redaction corpus', () => {
  for (const item of redactionCases) {
    const output = redactNotificationText(item.input, {
      redactPeople: item.redactPeople,
    })
    for (const value of item.mustContain)
      assert.ok(output.includes(value), item.input)
    for (const value of item.mustNotContain)
      assert.equal(output.includes(value), false, item.input)
  }
})
