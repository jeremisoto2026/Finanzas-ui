import test from 'node:test'
import assert from 'node:assert/strict'
import { enforceUserRateLimit } from '../server/rate-limit.js'

function clientWith(result) {
  const calls = []
  return {
    calls,
    rpc(name, args) {
      calls.push({ name, args })
      return Promise.resolve(result)
    },
  }
}

test('enforceUserRateLimit calls the database function with a fixed scope', async () => {
  const client = clientWith({ data: true, error: null })
  await enforceUserRateLimit(client, 'finance-write')
  assert.deepEqual(client.calls, [
    {
      name: 'consume_user_rate_limit',
      args: { p_scope: 'finance-write' },
    },
  ])
})

test('enforceUserRateLimit returns HTTP 429 when the user quota is exhausted', async () => {
  const client = clientWith({ data: false, error: null })
  await assert.rejects(
    enforceUserRateLimit(client, 'finance-ai-lab'),
    (error) =>
      error.statusCode === 429 && /límite de análisis/.test(error.message),
  )
})

test('enforceUserRateLimit propagates database errors instead of bypassing protection', async () => {
  const databaseError = { code: 'XX000', message: 'rate limiter unavailable' }
  const client = clientWith({ data: null, error: databaseError })
  await assert.rejects(
    enforceUserRateLimit(client),
    (error) => error === databaseError,
  )
})
