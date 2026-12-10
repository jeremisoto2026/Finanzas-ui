import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePeople, splitExpense } from '../src/lib/shared-expense.js'

test('lee las personas separadas por comas o «y»', () => {
  assert.deepEqual(parsePeople('Ana, Luis y Marta'), ['Ana', 'Luis', 'Marta'])
  assert.deepEqual(parsePeople(' ana ;  Ana  , José '), ['ana', 'José'])
  assert.deepEqual(parsePeople(''), [])
})

test('reparte en céntimos y los que sobran quedan en tu parte', () => {
  assert.deepEqual(splitExpense(10000, ['Ana', 'Luis']), {
    mineCents: 3334,
    shares: [
      { person: 'Ana', cents: 3333 },
      { person: 'Luis', cents: 3333 },
    ],
  })
  assert.equal(splitExpense(6000, ['Ana']).mineCents, 3000)
  assert.equal(splitExpense(1, ['Ana']), null)
  assert.equal(splitExpense(5000, []), null)
})
