import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('the app uses an explicit API transport and never replaces window.fetch', async () => {
  const [transport, client, entry] = await Promise.all([
    read('../src/lib/supabase.js'),
    read('../src/lib/api.js'),
    read('../src/main.jsx'),
  ])
  assert.match(transport, /export async function apiFetch\(/)
  assert.match(transport, /supabase\.auth\.getSession\(\)/)
  assert.match(transport, /fetchAndroidApi\(parsedUrl, method, input, init, sourceRequest\)/)
  assert.doesNotMatch(transport, /window\.fetch\s*=/)
  assert.doesNotMatch(transport, /installAuthenticatedApiFetch/)
  assert.match(client, /export \{ apiFetch \}/)
  assert.doesNotMatch(entry, /installAuthenticatedApiFetch/)
})

test('web and Android management writes share the same Edge Function route', async () => {
  const [transport, edge] = await Promise.all([
    read('../src/lib/supabase.js'),
    read('../supabase/functions/finance-management-write/index.ts'),
  ])
  assert.match(transport, /async function forwardManagementWrite/)
  assert.match(transport, /return forwardManagementWrite\(parsedUrl, method, init, sourceRequest\)/)
  assert.match(transport, /ANDROID_MANAGEMENT_WRITE_PATHS\.has\(parsedUrl\.pathname\)/)
  assert.match(transport, /functions\/v1\/finance-management-write/)
  assert.match(edge, /consume_user_rate_limit/)
  for (const path of ['/api/presupuestos', '/api/pagos-fijos', '/api/compras-cuotas', '/api/compromisos', '/api/deudas']) {
    assert.ok(edge.includes(path), `La Edge Function no enruta ${path}`)
  }
})
