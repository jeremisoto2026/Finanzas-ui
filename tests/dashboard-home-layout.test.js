import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('Inicio presenta una cabecera profesional centrada en el resumen financiero, sin accesos que distraigan', () => {
  const dashboard = read('src/pages/Dashboard.jsx')
  assert.match(dashboard, /Resumen financiero/)
  assert.match(dashboard, /<h1[^>]*>Inicio<\/h1>/)
  assert.match(dashboard, /bg-\[#0f1a2a\]/)
  assert.match(dashboard, /Tu dinero disponible/)
  assert.doesNotMatch(dashboard, /Nuevo gasto|Nuevo ingreso|Ver calendario/)
  assert.doesNotMatch(dashboard, /finanzas:open-new-expense|finanzas:open-new-income/)
})

test('Inicio conserva saldos, reservas, obligaciones y gráficos sin duplicar tarjetas exteriores', () => {
  const dashboard = read('src/pages/Dashboard.jsx')
  assert.match(dashboard, /<DineroDisponible selectedMonth=\{selectedMonth\} \/>/)
  assert.match(dashboard, /<ResumenMensual month=\{selectedMonth\} onMonthChange=\{setSelectedMonth\} \/>/)
  assert.match(dashboard, /<ResumenObligaciones \/>/)
  assert.match(dashboard, /<GraficoIngresos month=\{selectedMonth\} \/>/)
  assert.match(dashboard, /<GraficoGastos month=\{selectedMonth\} \/>/)
  assert.match(dashboard, /aria-label="Dinero disponible"/)
  assert.match(dashboard, /aria-label="Próximos compromisos"/)
  assert.match(dashboard, /aria-label="Evolución financiera"/)
  assert.doesNotMatch(dashboard, /function ChartPanel/)
  assert.doesNotMatch(dashboard, /Entiende tus cifras/)
})

test('La navegación principal conserva la apertura de movimientos desde sus páginas correspondientes', () => {
  const layout = read('src/components/layout/Layout.jsx')
  assert.match(layout, /if \(activePage === 'Dashboard'\) return <Dashboard onNavigate=\{onNavigate\} \/>/)
  assert.match(layout, /const abrirNuevoMovimiento = async/)
  assert.match(layout, /finanzas:open-new-expense/)
  assert.match(layout, /finanzas:open-new-income/)
})

test('el resumen mensual informa que las deudas quedan fuera de la previsión', () => {
  const summary = read('src/components/dashboard/ResumenMensual.jsx')
  assert.match(summary, /Información sobre las deudas:/)
  assert.match(summary, /no están incluidas en esta previsión/)
  assert.doesNotMatch(summary, /\/api\/deudas/)
})
