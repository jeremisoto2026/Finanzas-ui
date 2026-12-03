import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  classifyExpenseMerchant,
  classifyIncomeNotice,
  classifyExplicitBankNotificationDirection,
} from '../supabase/functions/notification-capture-sync/finance-intelligence.js'

const corpus = JSON.parse(readFileSync(resolve('android/app/src/test/resources/notification-evaluation-corpus.json'), 'utf8'))
const categoryNames = [
  'Alimentación', 'Salud e higiene', 'Transporte', 'Telefonía',
  'Suscripciones', 'Ropa', 'Tecnología', 'Nómina', 'Devoluciones',
  'Devolución de préstamo', 'Ingresos financieros', 'Prestaciones', 'Otros ingresos',
]
const categories = categoryNames.map((name, index) => ({ id: String(index + 1), name }))
const totals = { direction: 0, directionCorrect: 0, category: 0, categoryCorrect: 0 }

for (const item of corpus) {
  const direction = classifyExplicitBankNotificationDirection(item.text)
  totals.direction++
  if (direction === item.expected.direction) totals.directionCorrect++

  if (item.expected.direction === 'expense') {
    totals.category++
    if (classifyExpenseMerchant(item.merchant, categories).category?.name === item.expected.category) {
      totals.categoryCorrect++
    }
  } else if (item.expected.direction === 'income') {
    totals.category++
    if ((classifyIncomeNotice(item.text, categories).categoryName ?? null) === (item.expected.category ?? null)) {
      totals.categoryCorrect++
    }
  }
}

const percent = (correct, total) => total ? (100 * correct / total).toFixed(1) : 'n/a'
console.log(`Corpus sintético: ${corpus.length} casos`)
console.log(`Dirección: ${totals.directionCorrect}/${totals.direction} (${percent(totals.directionCorrect, totals.direction)}%)`)
console.log(`Categoría: ${totals.categoryCorrect}/${totals.category} (${percent(totals.categoryCorrect, totals.category)}%)`)
