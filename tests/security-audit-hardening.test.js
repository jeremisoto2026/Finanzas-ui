import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { scrubText } from '../src/lib/error-reporting.js'
import { csvCell } from '../src/lib/movements-csv-export.js'
import { isAllowedOrigin } from '../server/cors.js'
import { handleMerchantResourceRequest } from '../src/lib/merchant-resources.js'

const read = (path) =>
  readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('Sentry oculta importes sin símbolo de moneda pero conserva líneas de código', () => {
  const clean = scrubText('Saldo 1234,56 y -12.50 y 1.234,56 en app.js:12:34')
  assert.equal(clean.includes('1234,56'), false)
  assert.equal(clean.includes('12.50'), false)
  assert.equal(clean.includes('1.234,56'), false)
  assert.ok(clean.includes('app.js:12:34'))
})

test('El CSV neutraliza fórmulas aunque lleven espacios delante', () => {
  assert.ok(csvCell(' =HYPERLINK("x")').startsWith('"\''))
  assert.ok(csvCell('\n=1+1').startsWith('"\''))
  assert.equal(csvCell('Mercadona'), 'Mercadona')
})

test('Un comodín CORS no abarca subdominios anidados', () => {
  const previous = process.env.CORS_ALLOWED_ORIGINS
  process.env.CORS_ALLOWED_ORIGINS = 'https://*.vercel.app'
  try {
    assert.equal(isAllowedOrigin('https://finanzas-ui.vercel.app'), true)
    assert.equal(isAllowedOrigin('https://evil.attacker.vercel.app'), false)
  } finally {
    if (previous === undefined) delete process.env.CORS_ALLOWED_ORIGINS
    else process.env.CORS_ALLOWED_ORIGINS = previous
  }
})

test('La búsqueda de comercios rechaza nombres demasiado largos antes de consultar nada', async () => {
  let touched = false
  const supabase = new Proxy(
    {},
    {
      get() {
        touched = true
        throw new Error('no debe usarse')
      },
    },
  )
  const result = await handleMerchantResourceRequest({
    resource: 'merchant-lookup',
    method: 'POST',
    body: { merchant: 'A'.repeat(161) },
    supabase,
    userId: 'u',
  })
  assert.equal(result.status, 400)
  assert.equal(touched, false)
})

test('Los límites de uso cubren IA por llamada, búsquedas de comercios y borrado de cuenta', () => {
  const migration = read(
    'supabase/migrations/20261209100000_security_audit_hardening.sql',
  )
  const sync = read('supabase/functions/notification-capture-sync/index.ts')
  const lookup = read('src/lib/merchant-resources.js')
  const deletion = read('supabase/functions/delete-account/index.ts')
  assert.match(migration, /consume_user_rate_limit_units/)
  assert.match(sync, /consume_user_rate_limit_units/)
  assert.match(sync, /p_scope: "notification-ai"/)
  assert.match(lookup, /p_scope: 'merchant-lookup'/)
  assert.match(deletion, /account-deletion/)
})

test('Las funciones no devuelven mensajes internos de la base de datos', () => {
  for (const path of [
    'supabase/functions/finance-management-write/index.ts',
    'supabase/functions/finance-dashboard-read/index.ts',
    'supabase/functions/notification-capture-sync/index.ts',
  ]) {
    const source = read(path)
    assert.equal(
      /error instanceof Error\s*\?\s*error\.message/.test(source),
      false,
      path,
    )
  }
  const ai = read('supabase/functions/finance-ai-lab/index.ts')
  assert.equal(ai.includes('?key='), false)
  assert.match(ai, /"x-goog-api-key": apiKey/)
})

test('Los workflows fijan las acciones por SHA y limitan los secretos al paso que los usa', () => {
  for (const name of [
    'ci.yml',
    'preview-e2e.yml',
    'notification-ai-eval.yml',
    'android-companion.yml',
    'android-production.yml',
    'database-tests.yml',
  ]) {
    const workflow = read('.github/workflows/' + name)
    for (const line of workflow
      .split(/\r?\n/)
      .filter((item) => /^\s*uses:/.test(item))) {
      assert.match(line, /@[0-9a-f]{40}\b/, name + ': ' + line.trim())
    }
  }
  assert.match(read('playwright.config.js'), /trace: process\.env\.CI \? 'off'/)
})

test('Los comodines CORS de las Edge Functions tampoco abarcan subdominios anidados', () => {
  const cors = read('supabase/functions/_shared/cors.ts')
  assert.ok(cors.includes('.replace(/\\*/g, "[^/.]+")'))
})
