import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyExpenseMerchant } from '../supabase/functions/notification-capture-sync/finance-intelligence.js'

const categories = [
  { id: 'c-rest', name: 'Restaurantes' },
  { id: 'c-ali', name: 'Alimentación' },
]

test('bares, cafeterías y restaurantes se sugieren como Restaurantes', () => {
  for (const merchant of [
    'BAR DE EL PARQUE',
    'Café Central',
    'CAFETERÍA LUNA',
    'Restaurante Casa Pepe',
    'Pizzería Napoli',
  ]) {
    const result = classifyExpenseMerchant(merchant, categories)
    assert.equal(result.category?.id, 'c-rest', merchant)
    assert.equal(result.requiresReview, false, merchant)
  }
})

test('palabras que solo contienen «bar» no se toman por un bar', () => {
  for (const merchant of [
    'BARCELONA MOTOR',
    'Barbería Paco',
    'Ikea Baracaldo',
  ]) {
    assert.equal(
      classifyExpenseMerchant(merchant, categories).category,
      null,
      merchant,
    )
  }
})
