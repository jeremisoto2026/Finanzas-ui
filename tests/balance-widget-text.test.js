import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

async function loadWidgetModule() {
  const vite = await createServer({
    configFile: resolve(projectRoot, 'vite.config.js'),
    root: projectRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  try {
    return await vite.ssrLoadModule('/src/lib/native-widget.js')
  } finally {
    await vite.close()
  }
}

const normalize = (text) => text.replace(/\s/g, ' ')

test('el widget muestra lo mismo que Inicio: cuentas activas menos reservas activas', async () => {
  const { availableWidgetText } = await loadWidgetModule()
  const accounts = [
    { balance: 1000.1, currencyCode: 'EUR' },
    { balance: 0.2, currencyCode: 'eur ' },
    { balance: 500, currencyCode: 'EUR', isActive: false },
    { balance: 120, currencyCode: 'USD' },
  ]
  const reservations = [
    { amount: 100.15, currencyCode: 'EUR', status: 'active' },
    { amount: 50, currencyCode: 'EUR', status: 'released' },
    {
      amount: 30,
      currencyCode: 'EUR',
      status: 'active',
      accountIsActive: false,
    },
  ]
  // 1000,10 + 0,20 − 100,15 = 900,15 (sin errores de decimales).
  assert.equal(
    normalize(availableWidgetText(accounts, reservations)),
    '900,15 €',
  )
})

test('sin euros usa la otra moneda y sin cuentas no muestra nada', async () => {
  const { availableWidgetText } = await loadWidgetModule()
  assert.match(
    normalize(availableWidgetText([{ balance: 120, currencyCode: 'USD' }], [])),
    /^120,00 US\$$/,
  )
  assert.equal(availableWidgetText([], []), '')
})
