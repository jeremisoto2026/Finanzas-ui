import test from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyExpenseMerchant,
  classifyIncomeNotice,
  classifyExplicitBankNotificationDirection,
} from '../supabase/functions/notification-capture-sync/finance-intelligence.js'

import corpus from '../android/app/src/test/resources/notification-evaluation-corpus.json' with { type: 'json' }
const categoryNames = [
  'Alimentación',
  'Salud e higiene',
  'Transporte',
  'Telefonía',
  'Suscripciones',
  'Ropa',
  'Tecnología',
  'Nómina',
  'Devoluciones',
  'Devolución de préstamo',
  'Ingresos financieros',
  'Prestaciones',
  'Otros ingresos',
]
const categories = categoryNames.map((name, index) => ({
  id: String(index + 1),
  name,
}))

test('el corpus de evaluación contiene 64 casos sintéticos y balanceados', () => {
  assert.equal(corpus.length, 64)
  assert.equal(
    corpus.filter((item) => item.expected.direction === 'expense').length,
    26,
  )
  assert.equal(
    corpus.filter((item) => item.expected.direction === 'income').length,
    20,
  )
  assert.equal(corpus.filter((item) => item.expected.ignore).length, 18)
})

test('las reglas deterministas del servidor clasifican dirección y categoría sobre el corpus completo', () => {
  const failures = []
  for (const item of corpus) {
    const actualDirection = classifyExplicitBankNotificationDirection(item.text)
    if (actualDirection !== item.expected.direction) {
      failures.push(
        `${item.id}: dirección esperada ${item.expected.direction}, recibida ${actualDirection}`,
      )
    }

    if (item.expected.direction === 'expense') {
      const actual = classifyExpenseMerchant(item.merchant, categories)
      if (
        (actual.category?.name ?? null) !== (item.expected.category ?? null)
      ) {
        failures.push(
          `${item.id}: categoría de gasto esperada ${item.expected.category}, recibida ${actual.category?.name ?? null}`,
        )
      }
    } else if (item.expected.direction === 'income') {
      const actual = classifyIncomeNotice(item.text, categories)
      if ((actual.categoryName ?? null) !== (item.expected.category ?? null)) {
        failures.push(
          `${item.id}: categoría de ingreso esperada ${item.expected.category}, recibida ${actual.categoryName ?? null}`,
        )
      }
    }
  }
  assert.deepEqual(failures, [])
})

test('el corpus incluye movimientos en otras monedas con su moneda esperada', () => {
  const foreign = corpus.filter(
    (item) => item.expected.currency && item.expected.currency !== 'EUR',
  )
  assert.deepEqual(
    foreign.map((item) => `${item.id}:${item.expected.currency}`),
    ['expense-25:USD', 'expense-26:GBP', 'income-19:USD', 'income-20:GBP'],
  )
})
