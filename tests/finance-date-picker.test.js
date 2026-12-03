import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const dateFields = [
  'src/components/ingresos/IncomeFormDialog.jsx',
  'src/components/gastos/TablaGastos.jsx',
  'src/pages/Cuentas.jsx',
  'src/pages/Transferencias.jsx',
  'src/pages/Deudas.jsx',
  'src/pages/Compromisos.jsx',
  'src/components/configuracion/PlanPaymentDialogs.jsx',
  'src/pages/CalendarioFinanciero.jsx',
  'src/components/ReservasPanel.jsx',
]
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('los formularios de Finanzas usan el selector personalizado de fecha y mes', () => {
  for (const path of dateFields) {
    const source = read(path)
    assert.match(source, /<FinanceDatePicker/, path + ' debe usar FinanceDatePicker')
    assert.doesNotMatch(source, /<input\b[^>]*type\s*=\s*["'](?:date|month)["']/s, path + ' conserva un selector nativo')
  }
})

test('FinanceDatePicker presenta un calendario propio con tema oscuro y acento esmeralda', () => {
  const source = read('src/components/ui/FinanceDatePicker.jsx')
  assert.match(source, /role="dialog"/)
  assert.match(source, /aria-modal="true"/)
  assert.match(source, /bg-slate-900/)
  assert.match(source, /bg-emerald-600/)
  assert.match(source, /Seleccionar mes/)
  assert.match(source, /Seleccionar fecha/)
})

test('FinanceDatePicker conserva Tab y ofrece foco visible en sus controles', () => {
  const source = read('src/components/ui/FinanceDatePicker.jsx')
  assert.match(source, /onKeyDown=\{\(event\) => \{ if \(event\.key === 'Enter' \|\| event\.key === ' '\) \{ event\.preventDefault\(\); show\(\) \} \}\}/)
  assert.match(source, /focus-visible:ring-2 focus-visible:ring-emerald-400/)
  assert.doesNotMatch(source, /onKeyDown=\{\(event\) => \{ event\.preventDefault\(\); if/)
})

test('Preview y Producción comparten el pack de iconos actualizado', () => {
  const gradle = read('android/app/build.gradle.kts')
  const manifest = read('android/app/src/main/AndroidManifest.xml')
  const adaptive = read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')
  const round = read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml')
  const legacy = ['hdpi', 'mdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].map((density) => read('android/app/src/main/res/mipmap-' + density + '/ic_launcher.xml'))
  const foreground = read('android/app/src/main/res/drawable/ic_launcher_finanzas_foreground.xml')
  const notification = read('android/app/src/main/res/drawable/ic_stat_finanzas.xml')
  const pwa = read('public/manifest.webmanifest')

  assert.match(gradle, /getByName\("debug"\)[\s\S]*applicationIdSuffix = "\.preview"/)
  assert.match(gradle, /getByName\("release"\)/)
  assert.match(manifest, /android:icon="@mipmap\/ic_launcher"/)
  assert.match(adaptive, /@drawable\/ic_launcher_finanzas_foreground/)
  assert.match(round, /@drawable\/ic_launcher_finanzas_foreground/)
  for (const resource of legacy) assert.match(resource, /@drawable\/ic_launcher_finanzas_foreground/)
  assert.match(foreground, /strokeColor="#10B981"/)
  assert.match(foreground, /strokeColor="#FBBF24"/)
  assert.match(notification, /strokeColor="#FFFFFFFF"/)
  assert.match(pwa, /"src": "\/finanzas-icon.svg"/)
})
