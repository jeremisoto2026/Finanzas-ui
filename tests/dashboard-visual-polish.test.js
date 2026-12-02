import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('el resumen mensual usa un selector propio y no abre el selector nativo gris de Android', () => {
  const summary = read('src/components/dashboard/ResumenMensual.jsx')
  assert.doesNotMatch(summary, /type=["']month["']/)
  assert.match(summary, /role="dialog"/)
  assert.match(summary, /aria-modal="true"/)
  assert.match(summary, /Seleccionar mes/)
  assert.match(summary, /Aplicar mes/)
  assert.match(summary, /Mes actual/)
  assert.match(summary, /MONTHS\.map/)
  assert.match(summary, /Cambiar mes\. Mes seleccionado:/)
})

test('los recursos Android usan el emblema F con anillo en icono adaptativo y compatibilidad', () => {
  const foreground = read('android/app/src/main/res/drawable/ic_launcher_finanzas_foreground.xml')
  const fallback = read('android/app/src/main/res/mipmap-hdpi/ic_launcher.xml')
  const notification = read('android/app/src/main/res/drawable/ic_stat_finanzas.xml')
  assert.match(foreground, /strokeColor="#10B981"/)
  assert.match(foreground, /strokeColor="#FBBF24"/)
  assert.match(fallback, /ic_launcher_finanzas_foreground/)
  assert.match(notification, /strokeColor="#FFFFFFFF"/)
  assert.match(notification, /pathData="M7\.4,6\.1/)
})
