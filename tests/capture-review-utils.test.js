import test from 'node:test'
import assert from 'node:assert/strict'
import { groupRemoteEvents } from '../src/lib/capture-review-utils.js'

test('agrupa notificaciones espejo de BBVA y Revolut en un solo movimiento', () => {
  const result = groupRemoteEvents([
    {
      id: 'bbva-1',
      pair_key: 'movement-1',
      source_app: 'bbva',
      parsed_merchant: 'Supermercado',
      parsed_amount: 12.5,
      occurred_at: '2026-12-03T10:00:00.000Z',
      account_id: 'account-1',
      eventIds: ['bbva-1'],
    },
    {
      id: 'revolut-1',
      pair_key: 'movement-1',
      source_app: 'revolut',
      notification_title: 'Pago',
      occurred_at: '2026-12-03T10:00:01.000Z',
      status: 'paired',
    },
  ])

  assert.equal(result.length, 1)
  assert.equal(result[0].id, 'movement-1')
  assert.equal(result[0].merchant, 'Supermercado')
  assert.equal(result[0].amount, 12.5)
  assert.deepEqual(result[0].sources, ['bbva', 'revolut'])
  assert.deepEqual(result[0].eventIds, ['bbva-1', 'revolut-1'])
  assert.equal(result[0].isPaired, true)
})

test('conserva eventos independientes y los ordena por fecha descendente', () => {
  const result = groupRemoteEvents([
    { id: 'old', source_app: 'bbva', occurred_at: '2026-12-01T10:00:00Z' },
    { id: 'new', source_app: 'revolut', occurred_at: '2026-12-03T10:00:00Z' },
  ])

  assert.deepEqual(
    result.map((item) => item.id),
    ['new', 'old'],
  )
  assert.equal(result[1].merchant, 'Comercio no identificado')
  assert.equal(result[1].currencyCode, 'EUR')
  assert.equal(result[1].isPaired, false)
})
