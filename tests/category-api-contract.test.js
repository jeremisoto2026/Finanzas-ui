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
  const page = read('src/components/ingresos/TablaIngresos.jsx')
  const form = read('src/components/ingresos/IncomeFormDialog.jsx')
  assert.match(page, /apiFetch\('\\/api\\/ingresos\\?resource=categories'/)
  assert.match(form, /categoriasDisponibles\.map\(\(categoria\)/)
  assert.doesNotMatch(form, /<optgroup label="Ingresos habituales">/)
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

test('Android carga categorías activas de gastos y conserva el catálogo de respaldo', () => {
  const source = read('src/lib/supabase.js')
  assert.match(source, /parsedUrl\.pathname === '\/api\/gastos'/)
  assert.match(source, /\.eq\('is_active', true\)/)
  assert.match(source, /\.in\('direction', \['expense', 'both'\]\)/)
  assert.match(source, /DEFAULT_ANDROID_EXPENSE_CATEGORIES/)
})
