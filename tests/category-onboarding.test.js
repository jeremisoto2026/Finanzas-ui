import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const auth = readFileSync(new URL('../src/contexts/AuthContext.jsx', import.meta.url), 'utf8')
const catalog = readFileSync(new URL('../src/lib/category-catalog.js', import.meta.url), 'utf8')

test('el primer acceso prepara el catálogo universal completo con IDs y metadatos para IA y movimientos', () => {
  assert.match(auth, /DEFAULT_CATEGORY_CATALOG/)
  assert.match(auth, /from\('categories'\)[\s\S]*?select\('id, name, direction'\)/)
  assert.match(auth, /\.insert\(missing\)/)
  assert.match(auth, /icon_key: definition\.iconKey/)
  assert.match(auth, /color_hex: definition\.colorHex/)
  assert.match(auth, /is_default: true/)
  assert.match(catalog, /DEFAULT_EXPENSE_CATEGORY_DEFINITIONS/)
  assert.match(catalog, /DEFAULT_INCOME_CATEGORY_DEFINITIONS/)
})

test('las listas comunes no incluyen etiquetas personales como Venezuela o Familia', () => {
  assert.match(catalog, /Ropa y calzado/)
  assert.match(catalog, /Telefonía e Internet/)
  assert.match(catalog, /Cobros de préstamos/)
  assert.doesNotMatch(catalog, /Venezuela|Familia/)
})
