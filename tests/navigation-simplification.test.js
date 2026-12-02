import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('la navegación separa movimientos, planificación, deudas y reservas', () => {
  const sidebar = read('src/components/layout/Sidebar.jsx')
  const layout = read('src/components/layout/Layout.jsx')
  assert.match(sidebar, /label: 'Movimientos'/)
  assert.match(sidebar, /name: 'Deudas y reposiciones'/)
  assert.match(sidebar, /name: 'Reservas'/)
  assert.doesNotMatch(sidebar, /name: 'Compromisos'/)
  assert.match(layout, /activePage === 'Deudas y reposiciones'/)
  assert.match(layout, /activePage === 'Reservas'/)
  assert.match(layout, /page === 'Deudas'/)
  assert.match(layout, /page === 'Compromisos'/)
  assert.match(layout, /finanzas:show-debts/)
})

test('presupuestos y reservas tienen efectos diferentes', () => {
  const settings = read('src/pages/Configuracion.jsx')
  const dashboard = read('src/components/dashboard/DineroDisponible.jsx')
  const monthlySummary = read('src/components/dashboard/ResumenMensual.jsx')
  const commitments = read('src/pages/Compromisos.jsx')
  assert.match(settings, /No aparta dinero, no modifica el saldo de una cuenta ni genera un movimiento/)
  assert.doesNotMatch(dashboard, /Previsión de cierre/)
  assert.match(monthlySummary, /Gastos totales del mes/)
  assert.match(monthlySummary, /Ingresos totales del mes/)
  assert.match(monthlySummary, /Dinero estimado al final del mes/)
  assert.doesNotMatch(monthlySummary, /Previsión de cierre|Presupuesto pendiente|Gasto adicional no cubierto/)
  assert.match(monthlySummary, /totals\.expenses \+ .*forecast\.pendingTotal/)
  assert.match(monthlySummary, /forecast\.accountsTotal - forecast\.pendingTotal/)
  assert.match(monthlySummary, /forecast\.error \|\| \(forecast\.accountsTotal - forecast\.pendingTotal\) < 0 \? 'text-rose-300' : 'text-emerald-300'/)
  assert.match(monthlySummary, /Previsión informativa/)
  assert.match(monthlySummary, /No representa un saldo bancario garantizado/)
  assert.match(commitments, /Reposiciones y dinero adelantado/)
  assert.doesNotMatch(commitments, /ReservasPanel/)
})

test('los movimientos pendientes tienen una bandeja compacta sin controles de permisos', () => {
  const captures = read('src/pages/CapturasAutomaticas.jsx')
  assert.match(captures, /Movimientos pendientes/)
  const reviewMarkup = captures.slice(captures.lastIndexOf('\n  return (\n    <section'))
  assert.match(captures, /mode === 'settings'/)
  assert.doesNotMatch(reviewMarkup, /Aplicaciones autorizadas|Vincular aplicaciones con tus cuentas/)
  const automation = read('src/pages/Automatizaciones.jsx')
  const settings = read('src/pages/Ajustes.jsx')
  assert.doesNotMatch(automation, /CapturasAutomaticas mode="settings"/)
  assert.match(settings, /CapturasAutomaticas mode="settings"/)
  assert.match(settings, /Aplicaciones bancarias/)
  assert.match(captures, /Gastos pendientes/)
  assert.match(captures, /Ingresos pendientes/)
  assert.match(captures, /pendingMovementCount/)
  assert.doesNotMatch(captures, /Acceso a notificaciones/)
  assert.doesNotMatch(captures, /Ajustes de notificaciones/)
  assert.doesNotMatch(captures, /Sincronizar ahora/)
})

test('la barra móvil fija Calendario y organiza las herramientas secundarias en Más', () => {
  const layout = read('src/components/layout/Layout.jsx')
  const styles = read('src/styles/globals.css')
  const dashboard = read('src/pages/Dashboard.jsx')

  for (const label of ["label: 'Inicio'", "label: 'Gastos'", "label: 'Calendario'", "label: 'Ingresos'", "label: 'Más'"]) {
    assert.ok(layout.includes(label), 'Falta el acceso de la barra inferior ' + label)
  }
  for (const page of ['Transferencias', 'Gestión financiera', 'Cuentas', 'Reservas', 'Deudas y reposiciones', 'Movimientos pendientes', 'Recordatorios', 'Ajustes']) {
    assert.ok(layout.includes("name: '" + page + "'"), 'Falta la sección móvil ' + page)
  }
  const primaryNavigation = layout.match(/const primaryItems = \[([\s\S]*?)\n\]/)?.[1] || ''
  assert.doesNotMatch(primaryNavigation, /Automatizaciones/)
  assert.doesNotMatch(layout, /name: 'Automatizaciones'/)
  assert.match(layout, /section\.items\.filter\(\(item\) => item\.name !== activePage\)/)
  assert.match(layout, /visibleItems\.length === 0/)
  assert.match(layout, /role="dialog"/)
  assert.match(styles, /\.mobile-more-sheet/)
  assert.match(styles, /box-sizing: border-box/)
  assert.match(styles, /overflow-x: hidden/)
  assert.match(styles, /max-height: calc\(100dvh - var\(--finance-safe-area-top\)/)
  assert.match(styles, /align-items: flex-start;/)
  assert.match(styles, /padding: calc\(var\(--finance-safe-area-top\) \+ 0\.75rem\).*0\.75rem max\(0\.75rem, env\(safe-area-inset-right/)
  assert.match(styles, /\.mobile-more-backdrop\s*\{[^}]*z-index:\s*50/s)
  assert.match(styles, /\.mobile-more-backdrop\s*\{[^}]*inset:\s*0 0 calc\(4\.65rem \+ var\(--finance-safe-area-bottom\)\)/s)
  assert.match(styles, /max-height: calc\(100dvh - var\(--finance-safe-area-top\) - var\(--finance-safe-area-bottom\) - 4\.65rem - 1\.5rem\)/)
  assert.match(layout, /window\.history\.pushState\([\s\S]*finanzasMoreMenu: true/)
  assert.match(layout, /window\.addEventListener\('popstate', onBack\)/)
  assert.match(layout, /window\.addEventListener\('keydown', onKeyDown\)/)
  assert.match(layout, /event\.key === 'Escape'/)
  assert.match(styles, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/)
  const moneySummary = read('src/components/dashboard/DineroDisponible.jsx')
  assert.match(moneySummary, /Dinero total en tus cuentas/)
  assert.match(moneySummary, /Dinero reservado/)
  assert.match(moneySummary, /Margen de presupuesto/)
})
