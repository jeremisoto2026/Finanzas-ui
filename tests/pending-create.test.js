import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.window = globalThis.window || new EventTarget()
const { requestCreate, consumeCreate } =
  await import('../src/lib/pending-create.js')

test('el pedido de nuevo gasto se atiende una sola vez aunque la pantalla aún no escuche', () => {
  let avisos = 0
  requestCreate('finanzas:open-new-expense')
  assert.equal(consumeCreate('finanzas:open-new-income'), false)
  assert.equal(consumeCreate('finanzas:open-new-expense'), true)
  assert.equal(consumeCreate('finanzas:open-new-expense'), false)
  window.addEventListener('finanzas:open-new-expense', () => {
    if (consumeCreate('finanzas:open-new-expense')) avisos += 1
  })
  requestCreate('finanzas:open-new-expense')
  window.dispatchEvent(new Event('finanzas:open-new-expense'))
  assert.equal(avisos, 1)
})
