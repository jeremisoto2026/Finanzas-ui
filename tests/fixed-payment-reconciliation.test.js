import test from 'node:test'
import assert from 'node:assert/strict'
import { findFixedPaymentReconciliation } from '../src/lib/fixed-payment-reconciliation.js'

const rent = {
  id: 'rent-1',
  name: 'Alquiler',
  amount: 385,
  next_due_on: '2026-12-01',
  status: 'active',
  account_id: null,
  category_id: 'housing',
  fixed_payment_records: [],
}

test('reconcilia un gasto exacto aunque el concepto sea una transferencia y la categoría no coincida', () => {
  const result = findFixedPaymentReconciliation(
    {
      id: 'tx-1',
      amount: 385,
      occurredOn: '2026-12-02',
      accountId: 'revolut',
      categoryId: 'other-category',
      description: 'Transferencia realizada a Maria Carmen Saiz Moreno',
    },
    [rent],
  )

  assert.equal(result.automaticMatch?.paymentId, 'rent-1')
  assert.equal(result.automaticMatch?.periodKey, '2026-12-01')
  assert.equal(result.automaticMatch?.categoryMatches, false)
  assert.deepEqual(result.suggestions, [])
})

test('acepta una diferencia pequeña cuando cuenta e intervalo de fechas confirman el pago', () => {
  const result = findFixedPaymentReconciliation(
    {
      amount: 382.5,
      occurredOn: '2026-12-01',
      accountId: 'revolut',
      categoryId: 'housing',
    },
    [{ ...rent, account_id: 'revolut' }],
  )

  assert.equal(result.automaticMatch?.paymentId, 'rent-1')
  assert.equal(result.automaticMatch?.amountDifference, 2.5)
})

test('no concilia automáticamente si la cuenta configurada no coincide; ofrece sugerencia', () => {
  const result = findFixedPaymentReconciliation(
    {
      amount: 385,
      occurredOn: '2026-12-01',
      accountId: 'revolut',
    },
    [{ ...rent, account_id: 'bbva' }],
  )

  assert.equal(result.automaticMatch, null)
  assert.equal(result.suggestions[0]?.paymentId, 'rent-1')
  assert.equal(result.suggestions[0]?.accountMismatch, true)
})

test('no duplica un periodo ya registrado ni enlaza movimientos fuera de la ventana', () => {
  const paid = {
    ...rent,
    fixed_payment_records: [{ period_key: '2026-12-01' }],
  }
  assert.deepEqual(
    findFixedPaymentReconciliation(
      {
        amount: 385,
        occurredOn: '2026-12-01',
        accountId: 'revolut',
      },
      [paid],
    ),
    { automaticMatch: null, suggestions: [] },
  )

  assert.deepEqual(
    findFixedPaymentReconciliation(
      {
        amount: 385,
        occurredOn: '2026-12-12',
        accountId: 'revolut',
      },
      [rent],
    ),
    { automaticMatch: null, suggestions: [] },
  )
})

test('si dos pagos fijos son igual de plausibles, no selecciona ninguno automáticamente', () => {
  const result = findFixedPaymentReconciliation(
    {
      amount: 385,
      occurredOn: '2026-12-01',
      accountId: 'revolut',
    },
    [rent, { ...rent, id: 'rent-2', name: 'Otro pago fijo' }],
  )

  assert.equal(result.automaticMatch, null)
  assert.equal(result.suggestions.length, 2)
})
