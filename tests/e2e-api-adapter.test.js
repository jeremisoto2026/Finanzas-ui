import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('el adaptador local de Vercel enruta las APIs de gastos e ingresos y protege cada método', async () => {
  const vite = await createServer({
    configFile: resolve(projectRoot, 'vite.e2e.config.js'),
    root: projectRoot,
    server: { host: '127.0.0.1', port: 0, strictPort: false },
    logLevel: 'silent',
  })

  try {
    await vite.listen()
    const address = vite.httpServer.address()
    const baseUrl = 'http://127.0.0.1:' + address.port

    for (const route of ['/api/gastos', '/api/ingresos']) {
      for (const method of ['GET', 'POST']) {
        const response = await fetch(baseUrl + route, {
          method,
          headers:
            method === 'POST' ? { 'Content-Type': 'application/json' } : {},
          body:
            method === 'POST'
              ? JSON.stringify({ concepto: 'No debe guardarse' })
              : undefined,
        })
        assert.equal(response.status, 401, route + ' ' + method)
        const payload = await response.json()
        assert.match(payload.error, /iniciar sesión/)
      }
    }
  } finally {
    await vite.close()
  }
})
