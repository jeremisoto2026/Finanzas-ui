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

test('AI-only amount stays advisory and does not become the review amount', () => {
  const [item] = groupRemoteEvents([
    {
      id: 'event-ai-only',
      pair_key: 'pair-ai-only',
      source_app: 'android:com.example.bank',
      parsed_merchant: 'Comercio',
      parsed_amount: null,
      suggested_amount: 15,
      amount_source: 'ai',
      amount_mismatch: false,
      currency_code: 'EUR',
      occurred_at: '2026-12-03T10:00:00.000Z',
      status: 'needs_review',
    },
  ])

  assert.equal(item.amount, null)
  assert.equal(item.suggestedAmount, 15)
  assert.equal(item.amountSource, 'ai')
  assert.equal(item.amountMismatch, false)
})

test('parser amount remains authoritative when AI suggests a different amount', () => {
  const [item] = groupRemoteEvents([
    {
      id: 'event-mismatch',
      pair_key: 'pair-mismatch',
      source_app: 'android:com.example.bank',
      parsed_merchant: 'Comercio',
      parsed_amount: 12.5,
      suggested_amount: 15,
      amount_source: 'parser',
      amount_mismatch: true,
      currency_code: 'EUR',
      occurred_at: '2026-12-03T10:00:00.000Z',
      status: 'needs_review',
    },
  ])

  assert.equal(item.amount, 12.5)
  assert.equal(item.suggestedAmount, 15)
  assert.equal(item.amountSource, 'parser')
  assert.equal(item.amountMismatch, true)
})

test('marca el grupo como posible traspaso si algún aviso tiene la pista y conserva la moneda', () => {
  const [item] = groupRemoteEvents([
    {
      id: 'a',
      pair_key: 'p1',
      source_app: 'bbva',
      parsed_amount: 200,
      currency_code: 'EUR',
      occurred_at: '2026-12-06T10:00:00Z',
      status: 'needs_review',
      own_transfer_hint: false,
    },
    {
      id: 'b',
      pair_key: 'p1',
      source_app: 'revolut',
      parsed_amount: 200,
      currency_code: 'EUR',
      occurred_at: '2026-12-06T10:00:00Z',
      status: 'needs_review',
      own_transfer_hint: true,
    },
  ])
  assert.equal(item.ownTransferHint, true)
  const [usd] = groupRemoteEvents([
    {
      id: 'c',
      source_app: 'revolut',
      parsed_amount: 12.5,
      currency_code: 'USD',
      occurred_at: '2026-12-06T10:00:00Z',
      status: 'needs_review',
    },
  ])
  assert.equal(usd.ownTransferHint, false)
  assert.equal(usd.currencyCode, 'USD')
})

test('resuelve la cuenta detectada por el aviso o por la app vinculada', async () => {
  const { resolveDetectedAccountId } =
    await import('../src/lib/capture-review-utils.js')
  const accounts = [{ id: 'bbva' }, { id: 'revolut' }]
  const accountMappings = [
    { source_app: 'bbva', account_id: 'bbva' },
    { source_app: 'revolut', account_id: 'revolut' },
  ]
  assert.equal(
    resolveDetectedAccountId({
      detectedAccountId: 'revolut',
      sources: ['bbva'],
      accountMappings,
      accounts,
    }),
    'revolut',
  )
  assert.equal(
    resolveDetectedAccountId({ sources: ['bbva'], accountMappings, accounts }),
    'bbva',
  )
  // Dos apps vinculadas a cuentas distintas: hay que elegir.
  assert.equal(
    resolveDetectedAccountId({
      sources: ['bbva', 'revolut'],
      accountMappings,
      accounts,
    }),
    '',
  )
  // Una cuenta archivada o inexistente no se propone.
  assert.equal(
    resolveDetectedAccountId({
      detectedAccountId: 'borrada',
      sources: ['otra'],
      accountMappings,
      accounts,
    }),
    '',
  )
})
