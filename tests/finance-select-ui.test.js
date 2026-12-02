import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'

const files = [
  'src/components/NativeReminderSettings.jsx',
  'src/components/NotificationSettings.jsx',
  'src/components/dashboard/GraficoIngresos.jsx',
  'src/components/gastos/TablaGastos.jsx',
  'src/components/ingresos/TablaIngresos.jsx',
  'src/pages/Automatizaciones.jsx',
  'src/pages/CapturasAutomaticas.jsx',
  'src/pages/Compromisos.jsx',
  'src/pages/Configuracion.jsx',
  'src/pages/Cuentas.jsx',
  'src/pages/Deudas.jsx',
  'src/pages/Transferencias.jsx',
  'src/pages/CalendarioFinanciero.jsx',
  'src/components/CategoryManager.jsx',
]

test('todos los desplegables de la interfaz financiera usan el selector reutilizable', () => {
  for (const path of files) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
    assert.ok(source.includes('<FinanceSelect'), `${path} debe usar FinanceSelect`)
    assert.equal(source.includes('<select'), false, `${path} todavía contiene un selector nativo sin estilizar`)
  }
})

test('el selector ofrece un menú oscuro con iconos y estado seleccionado', () => {
  const source = readFileSync(new URL('../src/components/ui/FinanceSelect.jsx', import.meta.url), 'utf8')
  assert.ok(source.includes('ICON_RULES'))
  assert.ok(source.includes('role="listbox"'))
  assert.ok(source.includes('aria-selected={selected}'))
  assert.ok(source.includes('finance-select-option-icon'))
  assert.ok(source.includes('finance-select-trigger'))
  assert.ok(source.includes('createPortal'))
  assert.ok(source.includes("position: 'fixed'"))
  assert.equal(source.includes('<select'), false, 'FinanceSelect no debe contener ningún select nativo')
})

test('ningún componente de la app declara selectores HTML nativos', () => {
  const walk = (directory) => readdirSync(directory).flatMap((name) => {
    const path = new URL(name, directory)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
  const sourceFiles = walk(new URL('../src/', import.meta.url)).filter((path) => ['.jsx', '.tsx', '.js', '.ts'].some((extension) => path.pathname.endsWith(extension)))
  for (const path of sourceFiles) {
    const source = readFileSync(path, 'utf8')
    assert.equal(source.includes('<select'), false, `${path.pathname} contiene un selector nativo`)
  }
})
