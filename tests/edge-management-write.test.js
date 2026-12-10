import test from 'node:test'
import assert from 'node:assert/strict'
import { forwardManagementWrite } from '../server/edge-management-write.js'

async function forward(query, body) {
  const previous = { fetch: globalThis.fetch, url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY }
  process.env.SUPABASE_URL = 'https://ejemplo.supabase.co'
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ejemplo'
  let sent
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(init.body)
    return { status: 200, json: async () => ({ success: true }) }
  }
  const res = { setHeader() {}, status() { return this }, json() { return this } }
  try {
    await forwardManagementWrite({ method: 'PATCH', headers: { authorization: 'Bearer x' }, query, body }, res, '/api/compromisos')
  } finally {
    globalThis.fetch = previous.fetch
    process.env.SUPABASE_URL = previous.url
    process.env.SUPABASE_PUBLISHABLE_KEY = previous.key
  }
  return sent.body
}

test('las reservas de la web llegan a la Edge Function como reservas', async () => {
  const body = await forward({ resource: 'reservations', id: 'r1' }, { status: 'released' })
  assert.deepEqual(body, { status: 'released', id: 'r1', resource: 'reservations' })
})

test('la URL no puede añadir otros campos ni recursos desconocidos', async () => {
  const body = await forward({ resource: 'cualquiera', amount: '999', user_id: 'otro' }, { name: 'Viaje' })
  assert.deepEqual(body, { name: 'Viaje' })
})

test('lo que viene en el cuerpo manda sobre la URL', async () => {
  const body = await forward({ resource: 'reservations', id: 'url' }, { id: 'cuerpo', resource: 'transfers' })
  assert.deepEqual(body, { id: 'cuerpo', resource: 'transfers' })
})
