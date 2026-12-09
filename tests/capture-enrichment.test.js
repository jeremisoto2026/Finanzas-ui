import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyEnrichmentUpdates,
  buildEnrichmentUpdates,
  EXPENSE_ENRICHMENT_FIELDS,
  INCOME_ENRICHMENT_FIELDS,
} from '../supabase/functions/notification-capture-sync/capture-enrichment.js'

const analysedRow = {
  user_id: 'u1',
  source_app: 'bbva',
  fingerprint: 'f'.repeat(64),
  status: 'needs_review',
  notification_title: 'Mercadona',
  notification_text: 'IA: expense · confianza 0.80 · ',
  parsed_merchant: 'Mercadona',
  parsed_amount: 12.5,
  category_id: 'cat-1',
  category_suggestion: 'Alimentación',
  suggested_amount: null,
  amount_source: 'parser',
  amount_mismatch: false,
  account_id: 'acc-1',
  matched_transaction_id: null,
  ai_analyzed_at: '2026-12-06T10:00:00.000Z',
}

test('solo las filas con análisis de IA y pendientes generan una actualización', () => {
  const updates = buildEnrichmentUpdates(
    [
      analysedRow,
      { ...analysedRow, fingerprint: 'a'.repeat(64), ai_analyzed_at: null },
      { ...analysedRow, fingerprint: 'b'.repeat(64), status: 'posted' },
    ],
    {
      fields: EXPENSE_ENRICHMENT_FIELDS,
      keyFields: ['source_app', 'fingerprint'],
    },
  )
  assert.equal(updates.length, 1)
  assert.deepEqual(updates[0].match, {
    source_app: 'bbva',
    fingerprint: 'f'.repeat(64),
  })
})

test('la actualización nunca toca importe del parser, estado, cuenta ni transacción enlazada', () => {
  const [{ patch }] = buildEnrichmentUpdates([analysedRow], {
    fields: EXPENSE_ENRICHMENT_FIELDS,
    keyFields: ['source_app', 'fingerprint'],
  })
  for (const field of [
    'status',
    'parsed_amount',
    'account_id',
    'matched_transaction_id',
    'user_id',
    'fingerprint',
  ]) {
    assert.equal(field in patch, false, field)
  }
  assert.equal(patch.category_id, 'cat-1')
  assert.equal(patch.ai_analyzed_at, '2026-12-06T10:00:00.000Z')
  for (const field of [
    'status',
    'amount',
    'account_id',
    'matched_transaction_id',
  ]) {
    assert.equal(INCOME_ENRICHMENT_FIELDS.includes(field), false, field)
  }
})

test('al aplicar exige needs_review y sin análisis previo, así una fila revisada no cambia', async () => {
  const filters = []
  const supabase = {
    from(table) {
      const query = {
        update(patch) {
          filters.push(['table', table], ['patch', patch])
          return query
        },
        eq(field, value) {
          filters.push(['eq', field, value])
          return query
        },
        is(field, value) {
          filters.push(['is', field, value])
          return query
        },
        select() {
          return Promise.resolve({ data: [], error: null })
        },
      }
      return query
    },
  }
  const updates = buildEnrichmentUpdates([analysedRow], {
    fields: EXPENSE_ENRICHMENT_FIELDS,
    keyFields: ['source_app', 'fingerprint'],
  })
  const completed = await applyEnrichmentUpdates(
    supabase,
    'notification_capture_events',
    'u1',
    updates,
  )
  assert.equal(completed, 0)
  assert.deepEqual(
    filters.filter((item) => item[0] !== 'patch'),
    [
      ['table', 'notification_capture_events'],
      ['eq', 'user_id', 'u1'],
      ['eq', 'source_app', 'bbva'],
      ['eq', 'fingerprint', 'f'.repeat(64)],
      ['eq', 'status', 'needs_review'],
      ['is', 'ai_analyzed_at', null],
    ],
  )
})
