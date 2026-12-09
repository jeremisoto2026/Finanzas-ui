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
  assert.match(
    transport,
    /fetchAndroidApi\(parsedUrl, method, input, init, sourceRequest\)/,
  )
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
  assert.match(
    transport,
    /return forwardManagementWrite\(parsedUrl, method, init, sourceRequest\)/,
  )
  assert.match(
    transport,
    /ANDROID_MANAGEMENT_WRITE_PATHS\.has\(parsedUrl\.pathname\)/,
  )
  assert.match(transport, /functions\/v1\/finance-management-write/)
  assert.match(edge, /consume_user_rate_limit/)
  for (const path of [
    '/api/presupuestos',
    '/api/pagos-fijos',
    '/api/compras-cuotas',
    '/api/compromisos',
    '/api/deudas',
    '/api/gastos',
    '/api/ingresos',
    '/api/cuentas',
  ]) {
    assert.ok(edge.includes(path), `La Edge Function no enruta ${path}`)
  }
})

test('gastos e ingresos delegan sus escrituras en la Edge Function común', async () => {
  const [expenses, income, transport] = await Promise.all([
    read('../api/gastos.js'),
    read('../api/ingresos.js'),
    read('../src/lib/supabase.js'),
  ])
  assert.match(expenses, /forwardManagementWrite\(req, res, '\/api\/gastos'\)/)
  assert.match(income, /forwardManagementWrite\(req, res, '\/api\/ingresos'\)/)
  assert.match(transport, /'\/api\/gastos'/)
  assert.match(transport, /'\/api\/ingresos'/)
  assert.match(
    transport,
    /body = \{ \.\.\.Object\.fromEntries\(parsedUrl\.searchParams\.entries\(\)\), \.\.\.body \}/,
  )
})

test('cuentas, transferencias y reservas usan la Edge Function común para escrituras', async () => {
  const [accounts, commitments, adapter, transport, edge] = await Promise.all([
    read('../api/cuentas.js'),
    read('../api/compromisos.js'),
    read('../server/edge-management-write.js'),
    read('../src/lib/supabase.js'),
    read('../supabase/functions/finance-management-write/index.ts'),
  ])
  assert.match(accounts, /forwardManagementWrite\(req, res, '\/api\/cuentas'\)/)
  assert.match(
    commitments,
    /forwardManagementWrite\(req, res, '\/api\/compromisos'\)/,
  )
  assert.match(
    commitments,
    /function mapReservationRow[\s\S]*?goalAmount: row\.goal_amount[\s\S]*?goalDate: row\.goal_date[\s\S]*?\n}/,
    'la API de reservas debe devolver la meta de ahorro',
  )
  assert.doesNotMatch(adapter, /delete query\.resource/)
  assert.ok(
    transport.includes(
      "parsedUrl.searchParams.get('resource') === 'transfers'",
    ),
  )
  assert.ok(
    transport.includes(
      "parsedUrl.searchParams.get('resource') === 'reservations'",
    ),
  )
  assert.match(edge, /body\.resource === "transfers"/)
  assert.match(edge, /body\.resource === "reservations"/)
  assert.match(edge, /async function accountOperations/)
  assert.match(edge, /async function reservations/)
})

test('Android no mantiene una segunda implementación de escrituras financieras', async () => {
  const transport = await read('../src/lib/supabase.js')
  assert.match(
    transport,
    /ANDROID_MANAGEMENT_WRITE_PATHS\.has\(parsedUrl\.pathname\)/,
  )
  assert.match(
    transport,
    /return forwardManagementWrite\(parsedUrl, method, init, sourceRequest\)/,
  )
  for (const legacyHandler of [
    'createAndroidTransaction',
    'updateAndroidTransaction',
    'createAndroidAccount',
    'updateAndroidAccount',
    'deleteAndroidAccount',
    'resolveAndroidCategory',
  ]) {
    assert.doesNotMatch(
      transport,
      new RegExp('function ' + legacyHandler + '\\s*\\('),
    )
  }
  assert.match(transport, /async function handleAndroidReservations\(\)/)
  assert.match(transport, /async function handleAndroidTransfers\(\)/)
})
