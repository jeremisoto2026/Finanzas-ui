import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('database rate limiter has fixed per-user limits and private counters', async () => {
  const sql = await read(
    '../supabase/migrations/20261203005843_user_rate_limits.sql',
  )
  assert.match(sql, /primary key \(user_id, scope\)/)
  assert.match(sql, /enable row level security/)
  assert.match(sql, /revoke all on table public\.user_api_rate_limits/)
  assert.match(sql, /auth\.uid\(\)/)
  assert.match(
    sql,
    /finance-ai-lab[\s\S]*?v_minute_limit := 10[\s\S]*?v_day_limit := 100/,
  )
  assert.match(
    sql,
    /finance-write[\s\S]*?v_minute_limit := 60[\s\S]*?v_day_limit := 2000/,
  )
  assert.match(
    sql,
    /notification-sync[\s\S]*?v_minute_limit := 30[\s\S]*?v_day_limit := 600/,
  )
  assert.match(sql, /on conflict \(user_id, scope\) do update/)
  assert.match(
    sql,
    /grant execute on function public\.consume_user_rate_limit\(text\) to authenticated/,
  )
})

test('AI lab rate-limits before calling a model and reads the provider from environment', async () => {
  const ai = await read('../supabase/functions/finance-ai-lab/index.ts')
  assert.match(ai, /rpc\("consume_user_rate_limit"/)
  assert.match(ai, /p_scope: "finance-ai-lab"/)
  assert.match(ai, /rateAllowed\).*429/)
  assert.match(ai, /Deno\.env\.get\("FINANCE_AI_PROVIDER"\)/)
  assert.doesNotMatch(ai, /forceCloudflarePreviewTest\s*=\s*true/)
  assert.doesNotMatch(
    ai,
    /plan gratuito|Cloudflare rechazó|Gemini alcanzó su límite/i,
  )
})

test('all financial write entry points share the per-user limiter', async () => {
  const paths = [
    '../api/gastos.js',
    '../api/ingresos.js',
    '../api/cuentas.js',
    '../api/deudas.js',
    '../api/compromisos.js',
    '../api/pagos-fijos.js',
    '../api/compras-cuotas.js',
    '../api/presupuestos.js',
    '../api/cerrar-mes.js',
  ]
  for (const path of paths) {
    const source = await read(path)
    assert.match(source, /enforceUserRateLimit\(supabase/)
  }
  const [androidWrites, captureSync] = await Promise.all([
    read('../supabase/functions/finance-management-write/index.ts'),
    read('../supabase/functions/notification-capture-sync/index.ts'),
  ])
  assert.match(androidWrites, /rpc\("consume_user_rate_limit"/)
  assert.match(captureSync, /rpc\("consume_user_rate_limit"/)
})
