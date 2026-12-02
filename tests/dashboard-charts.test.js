import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('los gráficos de ingresos y gastos comparten una única estructura visual y lógica', () => {
  const shared = read('src/components/dashboard/GraficoDistribucion.jsx')
  const income = read('src/components/dashboard/GraficoIngresos.jsx')
  const expenses = read('src/components/dashboard/GraficoGastos.jsx')
  assert.match(income, /kind="income"/)
  assert.match(expenses, /kind="expense"/)
  assert.match(income, /GraficoDistribucion/)
  assert.match(expenses, /GraficoDistribucion/)
  assert.match(shared, /Detalle por categoría/)
  assert.match(shared, /chart\.data\.map\(\(item\)/)
  assert.doesNotMatch(shared, /chart\.data\.slice\(/)
  assert.match(shared, /Todas las categorías/)
})

test('los dos gráficos utilizan el mismo mes seleccionado en el resumen de Inicio', () => {
  const dashboard = read('src/pages/Dashboard.jsx')
  assert.match(dashboard, /<ResumenMensual month=\{selectedMonth\} onMonthChange=\{setSelectedMonth\} \/>/)
  assert.match(dashboard, /<GraficoIngresos month=\{selectedMonth\} \/>/)
  assert.match(dashboard, /<GraficoGastos month=\{selectedMonth\} \/>/)
})

test('los gráficos actualizan sus datos tras cambios de movimientos y al volver a la app', () => {
  const shared = read('src/components/dashboard/GraficoDistribucion.jsx')
  assert.match(shared, /finanzas:transactions-updated/)
  assert.match(shared, /window\.addEventListener\('focus'/)
  assert.match(shared, /visibilitychange/)
  assert.match(shared, /cache: 'no-store'/)
})

test('los gráficos diferencian carga, error, reintento y periodo sin movimientos', () => {
  const shared = read('src/components/dashboard/GraficoDistribucion.jsx')
  assert.match(shared, /role="status"/)
  assert.match(shared, /role="alert"/)
  assert.match(shared, /Reintentar/)
  assert.match(shared, /Todavía no hay/)
})

test('los gráficos solo suman importes positivos de movimientos con fecha y categoría de respaldo', () => {
  const shared = read('src/components/dashboard/GraficoDistribucion.jsx')
  assert.match(shared, /if \(!movement\.fecha\) return/)
  assert.match(shared, /Number\.isFinite\(amount\) \|\| amount <= 0/)
  assert.match(shared, /Otros ingresos/)
  assert.match(shared, /Otros gastos/)
})
