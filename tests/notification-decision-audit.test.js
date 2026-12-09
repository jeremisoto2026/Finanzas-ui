import test from 'node:test'
import assert from 'node:assert/strict'
import { recordNotificationDecisionResolution } from '../src/lib/notification-decision-audit.js'

function createSupabaseMock({ data = { id: 'audit-row' }, error = null } = {}) {
  const calls = { table: null, patch: null, filters: [] }
  const query = {
    update(patch) {
      calls.patch = patch
      return this
    },
    eq(column, value) {
      calls.filters.push([column, value])
      return this
    },
    select(columns) {
      calls.selected = columns
      return this
    },
    async maybeSingle() {
      return { data, error }
    },
  }
  return {
    calls,
    client: {
      from(table) {
        calls.table = table
        return query
      },
    },
  }
}

test('al confirmar un gasto solo persiste dirección, categoría y fecha de revisión', async () => {
  const mock = createSupabaseMock()
  const updated = await recordNotificationDecisionResolution({
    supabase: mock.client,
    userId: 'user-1',
    fingerprint: 'opaque-fingerprint-123456',
    direction: 'expense',
    category: 'Alimentación',
  })

  assert.equal(updated, true)
  assert.equal(mock.calls.table, 'notification_capture_decisions')
  assert.deepEqual(mock.calls.filters, [
    ['user_id', 'user-1'],
    ['capture_fingerprint', 'opaque-fingerprint-123456'],
  ])
  assert.equal(mock.calls.patch.final_direction, 'expense')
  assert.equal(mock.calls.patch.final_category, 'Alimentación')
  assert.equal(mock.calls.patch.discarded, false)
  assert.ok(Number.isFinite(Date.parse(mock.calls.patch.resolved_at)))
  assert.deepEqual(Object.keys(mock.calls.patch).sort(), [
    'discarded',
    'final_category',
    'final_direction',
    'resolved_at',
  ])
})

test('al descartar no conserva categoría ni contenido de la notificación', async () => {
  const mock = createSupabaseMock()
  await recordNotificationDecisionResolution({
    supabase: mock.client,
    userId: 'user-1',
    fingerprint: 'opaque-fingerprint-123456',
    direction: 'ignored',
    discarded: true,
    category: 'No debe guardarse',
  })

  assert.equal(mock.calls.patch.final_direction, 'ignored')
  assert.equal(mock.calls.patch.final_category, null)
  assert.equal(mock.calls.patch.discarded, true)
  assert.equal('amount' in mock.calls.patch, false)
  assert.equal('notification_text' in mock.calls.patch, false)
  assert.equal('merchant' in mock.calls.patch, false)
})

test('una captura sin fila de auditoría se tolera sin bloquear la revisión', async () => {
  const mock = createSupabaseMock({ data: null })
  const updated = await recordNotificationDecisionResolution({
    supabase: mock.client,
    userId: 'user-1',
    fingerprint: 'deterministic-capture-hash',
    direction: 'income',
    category: 'Nómina',
  })
  assert.equal(updated, false)
})

test('rechaza resultados inconsistentes antes de tocar Supabase', async () => {
  const mock = createSupabaseMock()
  await assert.rejects(
    recordNotificationDecisionResolution({
      supabase: mock.client,
      userId: 'user-1',
      fingerprint: 'opaque-fingerprint-123456',
      direction: 'ignored',
      discarded: false,
    }),
    /descarte debe coincidir/,
  )
  assert.equal(mock.calls.table, null)
})

test('un fallo de telemetría no bloquea la revisión financiera', async () => {
  const mock = createSupabaseMock({
    data: null,
    error: new Error('database unavailable'),
  })
  const originalWarn = console.warn
  console.warn = () => {}
  try {
    const updated = await recordNotificationDecisionResolution({
      supabase: mock.client,
      userId: 'user-1',
      fingerprint: 'opaque-fingerprint-123456',
      direction: 'income',
      category: 'Nómina',
    })
    assert.equal(updated, false)
  } finally {
    console.warn = originalWarn
  }
})
