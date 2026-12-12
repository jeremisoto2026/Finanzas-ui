import test from 'node:test'
import assert from 'node:assert/strict'
import {
  countPendingPurchases,
  visibleAttentionCounts,
} from '../src/lib/attention-counts.js'

test('pending purchases count paired notices once, like the review list', () => {
  assert.equal(
    countPendingPurchases([
      { id: 'a', pair_key: 'p1' },
      { id: 'b', pair_key: 'p1' },
      { id: 'c', pair_key: null },
    ]),
    2,
  )
  assert.equal(countPendingPurchases(null), 0)
})

test('pending movements stay visible after opening Revisar', () => {
  const counts = { 'Movimientos pendientes': 1, Ajustes: 3 }
  const reviewed = { 'Movimientos pendientes': 1, Ajustes: 3 }
  assert.deepEqual(visibleAttentionCounts(counts, reviewed), {
    'Movimientos pendientes': 1,
    Ajustes: 0,
  })
})
