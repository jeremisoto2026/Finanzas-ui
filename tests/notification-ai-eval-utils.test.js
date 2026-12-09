import test from 'node:test'
import assert from 'node:assert/strict'
import { isWorkersAiDailyQuotaError } from '../scripts/notification-ai-eval-utils.js'

test('detecta el código 4006 aunque Cloudflare lo devuelva con HTTP 400', () => {
  assert.equal(
    isWorkersAiDailyQuotaError(
      400,
      JSON.stringify({
        success: false,
        errors: [{ code: 4006, message: 'Daily free allocation exhausted' }],
      }),
    ),
    true,
  )
})

test('detecta agotamiento de cuota en respuestas de texto plano', () => {
  assert.equal(
    isWorkersAiDailyQuotaError(
      429,
      'Workers AI daily free allocation limit exceeded',
    ),
    true,
  )
})

test('no confunde un rate limit temporal con agotamiento de cuota diaria', () => {
  assert.equal(
    isWorkersAiDailyQuotaError(
      429,
      JSON.stringify({
        errors: [{ code: 10000, message: 'Too many requests' }],
      }),
    ),
    false,
  )
})

test('no marca como cuota agotada los errores ajenos al proveedor', () => {
  assert.equal(isWorkersAiDailyQuotaError(500, 'Internal server error'), false)
})
