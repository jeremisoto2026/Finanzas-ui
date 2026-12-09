import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fetchAllSupabaseRows,
  SUPABASE_PAGE_SIZE,
} from '../server/supabase-pagination.js'

function queryForRows(rows, ranges, error = null) {
  return () => ({
    async range(from, to) {
      ranges.push([from, to])
      if (error) return { data: null, error }
      return { data: rows.slice(from, to + 1), error: null }
    },
  })
}

test('fetchAllSupabaseRows recupera más de 1000 filas sin truncar ni duplicar', async () => {
  const rows = Array.from({ length: 2505 }, (_, id) => ({ id }))
  const ranges = []
  const result = await fetchAllSupabaseRows(queryForRows(rows, ranges))

  assert.equal(result.length, 2505)
  assert.deepEqual(result, rows)
  assert.deepEqual(ranges, [
    [0, 999],
    [1000, 1999],
    [2000, 2999],
  ])
})

test('fetchAllSupabaseRows hace una sola consulta cuando hay menos de una página', async () => {
  const rows = [{ id: 'a' }, { id: 'b' }]
  const ranges = []
  const result = await fetchAllSupabaseRows(queryForRows(rows, ranges))

  assert.deepEqual(result, rows)
  assert.deepEqual(ranges, [[0, 999]])
})

test('fetchAllSupabaseRows conserva el error de Supabase', async () => {
  const ranges = []
  const databaseError = { code: 'XX000', message: 'fallo simulado' }

  await assert.rejects(
    fetchAllSupabaseRows(queryForRows([], ranges, databaseError)),
    (error) => error === databaseError,
  )
})

test('fetchAllSupabaseRows valida límites para evitar bucles sin fin', async () => {
  assert.equal(SUPABASE_PAGE_SIZE, 1000)
  await assert.rejects(
    fetchAllSupabaseRows(() => ({}), { pageSize: 0 }),
    RangeError,
  )
  await assert.rejects(
    fetchAllSupabaseRows(queryForRows([{ id: 1 }], []), {
      pageSize: 1,
      maxPages: 1,
    }),
    /límite de páginas/,
  )
})
