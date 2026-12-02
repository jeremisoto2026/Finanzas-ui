import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const manager = readFileSync(new URL('../src/components/CategoryManager.jsx', import.meta.url), 'utf8')
const settings = readFileSync(new URL('../src/pages/Ajustes.jsx', import.meta.url), 'utf8')
const captureReview = readFileSync(new URL('../src/pages/CapturasAutomaticas.jsx', import.meta.url), 'utf8')
const aiLab = readFileSync(new URL('../src/pages/LaboratorioIA.jsx', import.meta.url), 'utf8')
const budgets = readFileSync(new URL('../api/presupuestos.js', import.meta.url), 'utf8')
const coreMigration = readFileSync(new URL('../supabase/migrations/20261116001147_finance_core.sql', import.meta.url), 'utf8')

test('el gestor permite categorías personalizadas por usuario y conserva referencias al archivarlas', () => {
  assert.match(settings, /<CategoryManager\s*\/>/)
  assert.match(manager, /\.eq\('user_id', user\.id\)/)
  assert.match(manager, /user_id: user\.id, \.\.\.patch, is_active: true, is_default: false/)
  assert.match(manager, /Categoría personalizada creada/)
  assert.match(manager, /update\(\{ is_active: active \}\)/)
  assert.match(manager, /movimientos, presupuestos e historial se conservarán/)
  assert.match(manager, /icon_key: form\.iconKey, color_hex: form\.colorHex/)
})

test('las categorías personalizadas activas están disponibles en revisión bancaria, IA y presupuestos', () => {
  assert.match(captureReview, /\.from\('categories'\)[\s\S]*?\.eq\('user_id', authData\.user\.id\)/)
  assert.match(captureReview, /\.in\('direction', \['expense', 'both'\]\)/)
  assert.match(aiLab, /\.eq\('user_id', auth\.user\.id\)/)
  assert.match(aiLab, /\.eq\('is_active', true\)/)
  assert.match(budgets, /findOrCreateCategory\(supabase, user\.id, category, 'expense'\)/)
})

test('la base de datos aísla categorías y presupuestos por propietario', () => {
  assert.match(coreMigration, /alter table public\.categories enable row level security/)
  assert.match(coreMigration, /'categories',/)
  assert.match(coreMigration, /'create policy %I on public\.%I for select to authenticated using \(\(select auth\.uid\(\)\) = user_id\)'/)
  assert.match(coreMigration, /foreign key \(category_id, user_id\) references public\.categories\(id, user_id\) on delete restrict/)
})

test('el catálogo compacto permite filtrar por tipo y buscar sin usar tarjetas grandes', () => {
  assert.match(manager, /directionFilter/)
  assert.match(manager, /setDirectionFilter\(value\)/)
  assert.match(manager, /Buscar categoría/)
  assert.match(manager, /min-h-11/)
  assert.doesNotMatch(manager, /rounded-xl border border-slate-800 bg-slate-900\/70 p-3/)
})
