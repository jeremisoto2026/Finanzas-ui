import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('expense and income DELETE support query IDs as well as request bodies', async () => {
  const [expenses, incomes] = await Promise.all([
    read('../api/gastos.js'),
    read('../api/ingresos.js'),
  ])
  assert.match(expenses, /req\.body\?\.id \?\? req\.query\?\.id/)
  assert.match(incomes, /req\.body\?\.id \?\? req\.query\?\.id/)
})
