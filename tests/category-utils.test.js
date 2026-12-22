import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeCategoryName, uniqueCategoryNames } from '../src/lib/category-utils.js'

test('normaliza mayúsculas, espacios y formato Unicode de una categoría', () => {
  assert.equal(normalizeCategoryName('  ALIMENTACIÓN  '), 'alimentación')
  assert.equal(normalizeCategoryName('Alimentación'), normalizeCategoryName('Alimentación'))
})

test('elimina categorías repetidas y conserva una etiqueta legible', () => {
  assert.deepEqual(
    uniqueCategoryNames(['Alimentación', ' alimentación ', 'ALIMENTACIÓN', 'Hogar', 'Hogar', '', null]),
    ['Alimentación', 'Hogar']
  )
})

test('filtra por categoría y trata los vacíos como «Sin categoría»', async () => {
  const { filterByCategory } = await import('../src/lib/category-utils.js')
  const items = [
    { categoria: 'Nómina', monto: 100 },
    { categoria: ' Trabajo / reparto ', monto: 50 },
    { categoria: '', monto: 5 },
  ]
  assert.equal(filterByCategory(items, ''), items)
  assert.deepEqual(filterByCategory(items, 'Nómina'), [items[0]])
  assert.deepEqual(filterByCategory(items, 'Trabajo / reparto'), [items[1]])
  assert.deepEqual(filterByCategory(items, 'Sin categoría'), [items[2]])
})
