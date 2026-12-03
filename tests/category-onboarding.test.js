import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const auth = readFileSync(new URL('../src/contexts/AuthContext.jsx', import.meta.url), 'utf8')
const catalog = readFileSync(new URL('../src/lib/category-catalog.js', import.meta.url), 'utf8')
const migration = readFileSync(new URL('../supabase/migrations/20261203030000_auth_user_profile_category_trigger.sql', import.meta.url), 'utf8')
const { DEFAULT_CATEGORY_CATALOG } = await import('../src/lib/category-catalog.js')

test('el trigger crea perfiles y siembra el catálogo completo para usuarios nuevos y existentes', () => {
  assert.match(migration, /after insert on auth\.users/)
  assert.match(migration, /insert into public\.profiles/)
  assert.match(migration, /insert into public\.categories/)
  assert.match(migration, /icon_key, color_hex, is_default, is_active/)
  assert.match(migration, /on conflict do nothing/)
  assert.match(migration, /from auth\.users as users/)
  assert.match(migration, /set direction = 'both'/)
  assert.doesNotMatch(migration, /\("[^"]+",\s*"(?:income|expense)"/)
  for (const category of DEFAULT_CATEGORY_CATALOG) {
    assert.ok(migration.includes(`('${category.name}', '${category.direction}'`), `Falta la categoría ${category.name} (${category.direction}) en el trigger`)
  }
  assert.match(catalog, /DEFAULT_EXPENSE_CATEGORY_DEFINITIONS/)
  assert.match(catalog, /DEFAULT_INCOME_CATEGORY_DEFINITIONS/)
})

test('el cliente solo comprueba el perfil y no siembra categorías en cada inicio de sesión', () => {
  assert.match(auth, /from\('profiles'\)[\s\S]*?select\('id'\)/)
  assert.match(auth, /if \(!profile\?\.id\)/)
  assert.doesNotMatch(auth, /from\('categories'\)/)
  assert.doesNotMatch(auth, /upsert\(\{ id: user\.id \}\)/)
})

test('las listas comunes no incluyen etiquetas personales como Venezuela o Familia', () => {
  assert.match(catalog, /Ropa y calzado/)
  assert.match(catalog, /Telefonía e Internet/)
  assert.match(catalog, /Cobros de préstamos/)
  assert.doesNotMatch(catalog, /Venezuela|Familia/)
})
