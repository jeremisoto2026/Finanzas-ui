import test from 'node:test'
import assert from 'node:assert/strict'
import {
  duplicateSearchRange,
  findPossibleDuplicate,
} from '../src/lib/capture-duplicate-check.js'

const expense = (overrides) => ({
  id: 't1',
  kind: 'expense',
  amount: 3.4,
  occurred_on: '2026-12-29',
  idempotency_key: 'otra-compra',
  ...overrides,
})

test('detecta un gasto con el mismo importe el mismo día o el contiguo', () => {
  const found = findPossibleDuplicate(
    [
      expense({ id: 'ayer', occurred_on: '2026-12-28' }),
      expense({ id: 'hoy' }),
    ],
    { amount: 3.4, occurredOn: '2026-12-29', idempotencyKey: 'esta' },
  )
  assert.equal(found.id, 'hoy')
})

test('no avisa si cambia el importe o hay más de un día de diferencia', () => {
  const list = [
    expense({ amount: 3.5 }),
    expense({ occurred_on: '2026-12-26' }),
    expense({ occurred_on: null }),
  ]
  assert.equal(
    findPossibleDuplicate(list, { amount: 3.4, occurredOn: '2026-12-29' }),
    null,
  )
})

test('no se confunde con el gasto que esta misma compra ya creó', () => {
  assert.equal(
    findPossibleDuplicate([expense({ idempotency_key: 'esta' })], {
      amount: 3.4,
      occurredOn: '2026-12-29',
      idempotencyKey: 'esta',
    }),
    null,
  )
})

test('el rango de búsqueda cubre el día anterior y el siguiente', () => {
  assert.deepEqual(duplicateSearchRange('2026-12-31'), {
    from: '2026-12-30',
    to: '2027-01-01',
  })
  assert.equal(duplicateSearchRange('no es fecha'), null)
})
