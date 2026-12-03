import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const expenses = readFileSync(resolve(root, 'src/components/gastos/TablaGastos.jsx'), 'utf8')
const filters = readFileSync(resolve(root, 'src/components/gastos/ExpenseFilters.jsx'), 'utf8')

test('Gastos presenta un resumen visual, filtros compactos e historial simplificado', () => {
  assert.match(expenses, /Control de salidas/)
  assert.match(expenses, /bg-gradient-to-br from-\[#101b2d\]/)
  assert.match(filters, /aria-label="Filtros de gastos"/)
  assert.match(filters, /grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3/)
  assert.match(filters, /filtrosActivos/)
  assert.match(filters, /Limpiar filtros/)
  assert.match(expenses, /En qué se va tu dinero/)
  assert.match(expenses, /resumenCategorias\.map/)
  assert.match(expenses, /style=\{\{ width: porcentaje \+ '%' \}\}/)
  assert.match(expenses, /aria-label="Todos los gastos"/)
  assert.match(expenses, /role="list" aria-label="Movimientos de gastos"/)
  assert.match(expenses, /role="listitem"/)
  assert.match(expenses, /gastosFiltrados\.map\(\(gasto\) =>/)
  assert.match(expenses, /aria-label="Cuenta de salida"/)
  assert.doesNotMatch(expenses, /min-w-\[1040px\]/)
  assert.doesNotMatch(expenses, /Desliza horizontalmente para consultar todas las columnas/)
})

test('El rediseño conserva las operaciones reales de gastos', () => {
  assert.match(expenses, /apiFetch\('\/api\/gastos'/)
  assert.match(expenses, /method: editingGastoId \? 'PATCH' : 'POST'/)
  assert.match(expenses, /method: 'DELETE'/)
  assert.match(expenses, /idempotencyKey/)
  assert.match(expenses, /setQueryData\(transactionQueryKeys\.expenses/)
  assert.match(expenses, /onClick=\{exportarCSV\}/)
  assert.match(expenses, /onClick=\{\(\) => editarGasto\(gasto\)\}/)
  assert.match(expenses, /onClick=\{\(\) => eliminarGasto\(gasto\)\}/)
})
