import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('cada pendiente se asigna a una opción visible del menú Más', async () => {
  const [hook, layout] = await Promise.all([
    read('../src/hooks/useSettingsAttention.js'),
    read('../src/components/layout/Layout.jsx'),
  ])
  assert.match(hook, /'Movimientos pendientes': purchaseKeys\.size \+ pendingIncome/)
  assert.match(hook, /Ajustes: incompleteRules/)
  const countStart = hook.indexOf('const nextCounts = {')
  const countEnd = hook.indexOf('\\n    }', countStart)
  const countBlock = hook.slice(countStart, countEnd === -1 ? hook.length : countEnd)
  assert.doesNotMatch(countBlock, /'Compras pendientes':|Automatizaciones:/)
  assert.match(layout, /attentionCounts\[item\.name\]/)
  assert.match(layout, /itemAttention > 0/)
  assert.match(layout, /attentionCount=\{attentionCounts\.Ajustes \|\| 0\}/)
})

test('los contadores se marcan como revisados usando el nombre de la pantalla visible', async () => {
  const hook = await read('../src/hooks/useSettingsAttention.js')
  const layout = await read('../src/components/layout/Layout.jsx')
  assert.match(hook, /Movimientos pendientes/)
  assert.match(hook, /reviewed\.Ajustes = reviewed\.Automatizaciones/)
  assert.match(layout, /markViewed\(activePage\)/)
})
