import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isMissingColumnError,
  selectWithOptionalColumns,
} from '../src/lib/optional-columns.js'

test('pide las columnas opcionales cuando la base de datos ya las tiene', async () => {
  const calls = []
  const result = await selectWithOptionalColumns(
    async (columns) => {
      calls.push(columns)
      return { data: [{ id: 1, own_transfer_hint: true }], error: null }
    },
    'id',
    ['own_transfer_hint'],
  )
  assert.deepEqual(calls, ['id, own_transfer_hint'])
  assert.equal(result.data[0].own_transfer_hint, true)
})

test('repite sin la columna opcional si la migración aún no se aplicó', async () => {
  const calls = []
  const result = await selectWithOptionalColumns(
    async (columns) => {
      calls.push(columns)
      return columns.includes('own_transfer_hint')
        ? {
            data: null,
            error: {
              code: '42703',
              message:
                'column notification_capture_events.own_transfer_hint does not exist',
            },
          }
        : { data: [{ id: 1 }], error: null }
    },
    'id',
    ['own_transfer_hint'],
  )
  assert.deepEqual(calls, ['id, own_transfer_hint', 'id'])
  assert.deepEqual(result.data, [{ id: 1 }])
})

test('no oculta otros errores de Supabase', async () => {
  let calls = 0
  const result = await selectWithOptionalColumns(
    async () => {
      calls += 1
      return {
        data: null,
        error: { code: '42501', message: 'permission denied' },
      }
    },
    'id',
    ['own_transfer_hint'],
  )
  assert.equal(calls, 1)
  assert.equal(result.error.code, '42501')
  assert.equal(isMissingColumnError(null), false)
})
