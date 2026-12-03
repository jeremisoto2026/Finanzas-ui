import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const income = readFileSync(resolve(root, 'src/components/ingresos/TablaIngresos.jsx'), 'utf8')
const filters = readFileSync(resolve(root, 'src/components/ingresos/IncomeFilters.jsx'), 'utf8')
const analytics = readFileSync(resolve(root, 'src/lib/income-analytics.js'), 'utf8')

test('Ingresos comparte la estructura visual compacta de Gastos', () => {
  assert.match(income, /Control de entradas/)
  assert.match(income, /bg-gradient-to-br from-\[#101b2d\]/)
  assert.match(filters, /aria-label="Filtros de ingresos"/)
  assert.match(income, /const filtrosActivos = \[filtroMes, filtroMetodo, filtroCuenta, filtroCategoria\]/)
  assert.match(filters, /xl:grid-cols-4/)
  assert.match(filters, /Limpiar filtros/)
  assert.match(income, /De dónde vienen tus ingresos/)
  assert.match(income, /resumenCategorias\.map/)
  assert.match(analytics, /item\.tipo === 'fijo'/)
  assert.match(income, /Objetivo mensual/)
  assert.match(income, /aria-label="Todos los ingresos"/)
  assert.match(income, /role="list" aria-label="Movimientos de ingresos"/)
  assert.match(income, /role="listitem"/)
  assert.doesNotMatch(income, /LAYOUT DE DOS COLUMNAS/)
  assert.doesNotMatch(income, /min-w-\[1040px\]/)
})

test('El nuevo diseño conserva las operaciones reales de ingresos', () => {
  assert.match(income, /apiFetch\('\/api\/ingresos'/)
  assert.match(income, /method: editingIngresoId \? 'PATCH' : 'POST'/)
  assert.match(income, /method: 'DELETE'/)
  assert.match(income, /idempotencyKey/)
  assert.match(income, /onClick=\{exportarCSV\}/)
  assert.match(income, /onClick=\{\(\) => editarIngreso\(ingreso\)\}/)
  assert.match(income, /onClick=\{\(\) => eliminarIngreso\(ingreso\)\}/)
  assert.match(income, /Cuenta de entrada/)
  assert.match(income, /Fijo/)
  assert.match(income, /Variable/)
})
