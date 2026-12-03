import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  classifyExpenseMerchant,
  classifyIncomeNotice,
  classifyExplicitBankNotificationDirection,
} from '../supabase/functions/notification-capture-sync/finance-intelligence.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const corpus = JSON.parse(readFileSync(resolve(root, 'android/app/src/test/resources/notification-evaluation-corpus.json'), 'utf8'))
const categoryNames = [
  'Alimentación', 'Salud e higiene', 'Transporte', 'Telefonía',
  'Suscripciones', 'Ropa', 'Tecnología', 'Nómina', 'Devoluciones',
  'Devolución de préstamo', 'Ingresos financieros', 'Prestaciones', 'Otros ingresos',
]
const categories = categoryNames.map((name, index) => ({ id: String(index + 1), name }))

test('el corpus de evaluación contiene 60 casos sintéticos y balanceados', () => {
  assert.equal(corpus.length, 60)
  assert.equal(corpus.filter((item) => item.expected.direction === 'expense').length, 24)
  assert.equal(corpus.filter((item) => item.expected.direction === 'income').length, 18)
  assert.equal(corpus.filter((item) => item.expected.ignore).length, 18)
})

test('las reglas deterministas del servidor clasifican dirección y categoría sobre el corpus completo', () => {
  const failures = []
  for (const item of corpus) {
    const actualDirection = classifyExplicitBankNotificationDirection(item.text)
    if (actualDirection !== item.expected.direction) {
      failures.push(`${item.id}: dirección esperada ${item.expected.direction}, recibida ${actualDirection}`)
    }

    if (item.expected.direction === 'expense') {
      const actual = classifyExpenseMerchant(item.merchant, categories)
      if ((actual.category?.name ?? null) !== (item.expected.category ?? null)) {
        failures.push(`${item.id}: categoría de gasto esperada ${item.expected.category}, recibida ${actual.category?.name ?? null}`)
      }
    } else if (item.expected.direction === 'income') {
      const actual = classifyIncomeNotice(item.text, categories)
      if ((actual.categoryName ?? null) !== (item.expected.category ?? null)) {
        failures.push(`${item.id}: categoría de ingreso esperada ${item.expected.category}, recibida ${actual.categoryName ?? null}`)
      }
    }
  }
  assert.deepEqual(failures, [])
})
