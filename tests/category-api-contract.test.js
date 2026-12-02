import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('las APIs web exponen solo categorías activas propias y compatibles con su dirección', () => {
  const expenses = read('api/gastos.js')
  const incomes = read('api/ingresos.js')
  for (const source of [expenses, incomes]) {
    assert.match(source, /\.eq\('user_id', user\.id\)/)
    assert.match(source, /\.eq\('is_active', true\)/)
    assert.match(source, /uniqueCategoryNames\(\(data \|\| \[\]\)\.map\(\(row\) => row\.name\)\)/)
  }
  assert.match(expenses, /in\('direction', \['expense', 'both'\]\)/)
  assert.match(incomes, /req\.query\?\.resource === 'categories'/)
  assert.match(incomes, /in\('direction', \['income', 'both'\]\)/)
  assert.doesNotMatch(expenses, /DEFAULT_EXPENSE_CATEGORIES/)
  assert.doesNotMatch(incomes, /DEFAULT_INCOME_CATEGORIES/)
})

test('los formularios utilizan el catálogo dinámico', () => {
  const source = read('src/components/ingresos/TablaIngresos.jsx')
  assert.match(source, /fetch\('\/api\/ingresos\?resource=categories'/)
  assert.match(source, /categoriasDisponibles\.map\(\(categoria\)/)
  assert.doesNotMatch(source, /<optgroup label="Ingresos habituales">/)
})

test('el administrador permite crear, editar y archivar sin borrar referencias', () => {
  const manager = read('src/components/CategoryManager.jsx')
  const settings = read('src/pages/Ajustes.jsx')
  assert.match(manager, /from\('categories'\)/)
  assert.match(manager, /\.insert\(/)
  assert.match(manager, /\.update\(/)
  assert.match(manager, /is_active: active/)
  assert.match(manager, /is_default: false/)
  assert.doesNotMatch(manager, /\.delete\(/)
  assert.match(settings, /CategoryManager/)
})

test('Android carga categorías activas de gastos e ingresos desde la misma tabla', () => {
  const source = read('src/lib/supabase.js')
  const routes = read('src/lib/native-dashboard-api.js')
  assert.match(routes, /'\/api\/gastos': 'expenses'/)
  assert.match(routes, /'\/api\/ingresos': 'incomes'/)
  assert.match(routes, /getAndroidCreateKind\(pathname\)/)
  assert.match(source, /\.in\('direction', \[direction, 'both'\]\)/)
  assert.doesNotMatch(source, /DEFAULT_ANDROID_EXPENSE_CATEGORIES/)
})
