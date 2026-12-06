import test from 'node:test'
import assert from 'node:assert/strict'
import { looksLikeOwnAccountTransfer } from '../supabase/functions/notification-capture-sync/own-transfer.js'

test('detecta la redacción de traspasos entre cuentas propias', () => {
  for (const text of [
    'Traspaso realizado: 200,00 € a tu cuenta de ahorro',
    'Has hecho un traspaso de 50,00 EUR',
    'Transferencia entre tus cuentas de 120,00 €',
    'Movimiento entre cuentas propias: 30,00 €',
    'Has enviado 20,00 € a tu cuenta de ahorro',
    'You moved €40.00 to your other account',
    'Transfer between your accounts completed',
  ]) {
    assert.equal(looksLikeOwnAccountTransfer(text), true, text)
  }
})

test('no marca transferencias de terceros, Bizum ni compras', () => {
  for (const text of [
    'Te han hecho una transferencia a tu cuenta de 75,00 €',
    'Has recibido 75,00 EUR de Ana',
    'Bizum enviado: 12,00 €',
    'Has pagado 2,50 € en Supermercado Altet',
    'Transferencia recibida de ACME SL',
    '',
    null,
  ]) {
    assert.equal(looksLikeOwnAccountTransfer(text), false, String(text))
  }
})
