import test from 'node:test'
import assert from 'node:assert/strict'
import {
  madridDateKey,
  matchExpectedPayments,
} from '../src/lib/expected-payments.js'

const fixed = (overrides = {}) => ({
  id: 'fp-abogado',
  name: 'Abogado',
  amount: 26.91,
  amount_mode: 'fixed',
  merchant_patterns: [],
  next_due_on: '2026-12-14',
  account_id: null,
  category_id: 'cat-servicios',
  status: 'active',
  fixed_payment_records: [],
  ...overrides,
})

const installment = (overrides = {}) => ({
  id: 'inst-3',
  plan_id: 'plan-amazon',
  installment_number: 3,
  amount: 14.1,
  due_on: '2026-12-14',
  status: 'scheduled',
  transaction_id: null,
  due_date_precision: 'day',
  installment_plans: {
    name: 'Amazon',
    status: 'active',
    category_id: 'cat-compras',
  },
  ...overrides,
})

const item = (overrides = {}) => ({
  id: 'review-1',
  amount: 26.91,
  currencyCode: 'EUR',
  occurredOn: '2026-12-14',
  accountId: 'acc-revolut',
  merchant: 'Abogados Legalitas',
  ...overrides,
})

test('a notice with the fixed payment amount and date becomes that payment', () => {
  const [match] = matchExpectedPayments([item()], {
    fixedPayments: [fixed()],
  })
  assert.equal(match.kind, 'fixed')
  assert.equal(match.fixedPaymentId, 'fp-abogado')
  assert.equal(match.periodKey, '2026-12-14')
  assert.equal(match.name, 'Abogado')
  assert.equal(match.categoryId, 'cat-servicios')
})

test('a notice with the exact instalment amount becomes that cuota', () => {
  const [match] = matchExpectedPayments(
    [item({ id: 'review-2', amount: 14.1, merchant: 'Amazon' })],
    { installments: [installment()] },
  )
  assert.equal(match.kind, 'installment')
  assert.equal(match.installmentId, 'inst-3')
  assert.equal(match.name, 'Amazon · cuota 3')
  assert.equal(match.categoryId, 'cat-compras')
})

test('instalments need the exact amount and a close date', () => {
  const data = { installments: [installment()] }
  assert.equal(matchExpectedPayments([item({ amount: 14.11 })], data).length, 0)
  assert.equal(
    matchExpectedPayments(
      [item({ amount: 14.1, occurredOn: '2026-12-25' })],
      data,
    ).length,
    0,
  )
  assert.equal(
    matchExpectedPayments(
      [item({ amount: 14.1, occurredOn: '2026-12-20' })],
      data,
    ).length,
    1,
  )
})

test('paid instalments, paused plans and other currencies are ignored', () => {
  assert.equal(
    matchExpectedPayments([item({ amount: 14.1 })], {
      installments: [installment({ transaction_id: 'tx-1' })],
    }).length,
    0,
  )
  assert.equal(
    matchExpectedPayments([item({ amount: 14.1 })], {
      installments: [
        installment({
          installment_plans: { name: 'Amazon', status: 'paused' },
        }),
      ],
    }).length,
    0,
  )
  assert.equal(
    matchExpectedPayments([item({ amount: 14.1, currencyCode: 'USD' })], {
      installments: [installment()],
    }).length,
    0,
  )
})

test('ambiguous matches stay as normal expenses', () => {
  // One notice fits two cuotas with the same amount.
  assert.equal(
    matchExpectedPayments([item({ amount: 14.1 })], {
      installments: [installment(), installment({ id: 'inst-4' })],
    }).length,
    0,
  )
  // Two notices fit the same cuota.
  assert.equal(
    matchExpectedPayments(
      [item({ amount: 14.1 }), item({ id: 'review-9', amount: 14.1 })],
      { installments: [installment()] },
    ).length,
    0,
  )
})

test('the fixed payment period that is already paid is not proposed', () => {
  assert.equal(
    matchExpectedPayments([item()], {
      fixedPayments: [
        fixed({ fixed_payment_records: [{ period_key: '2026-12-14' }] }),
      ],
    }).length,
    0,
  )
})

test('notice dates are read in Madrid time', () => {
  assert.equal(madridDateKey('2026-12-13T23:30:00Z'), '2026-12-14')
})
