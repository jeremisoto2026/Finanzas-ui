import test from 'node:test'
import assert from 'node:assert/strict'
import { ACCOUNT_EXPORT_TABLES, buildAccountExportCsv, buildAccountExportPayload } from '../src/lib/account-data-export.js'
import { fetchAllSupabaseRows } from '../src/lib/supabase-pagination.js'
import {
  getTokenAuthTime,
  hasRecentAuthentication,
  hasValidDeletionConfirmation,
} from '../supabase/functions/delete-account/guards.js'

test('la exportación incluye los conjuntos financieros y notificaciones propios', () => {
  for (const table of [
    'accounts', 'transactions', 'transfers', 'budgets', 'debts', 'reservations',
    'fixed_payments', 'installments', 'financial_items', 'notification_capture_events',
    'notification_income_candidates', 'merchant_category_rules', 'ai_merchant_suggestion_cache',
  ]) {
    assert.ok(ACCOUNT_EXPORT_TABLES.includes(table), `Falta la tabla ${table}`)
  }
  assert.equal(new Set(ACCOUNT_EXPORT_TABLES).size, ACCOUNT_EXPORT_TABLES.length)
})

test('el paquete de exportación contiene la cuenta y excluye credenciales y tokens técnicos', () => {
  const payload = buildAccountExportPayload({
    user: { id: 'user-1', email: 'persona@example.com', created_at: '2026-01-01T00:00:00Z' },
    profile: { display_name: 'Persona', currency_code: 'EUR' },
    data: { accounts: [{ id: 'account-1' }] },
    exportedAt: '2026-12-03T12:00:00.000Z',
  })
  assert.equal(payload.format, 'finanzas-account-export')
  assert.equal(payload.account.id, 'user-1')
  assert.equal(payload.profile.currency_code, 'EUR')
  assert.equal(payload.data.accounts.length, 1)
  assert.ok(payload.excluded.includes('credenciales'))
  assert.ok(payload.excluded.includes('tokens de notificaciones push'))
  assert.equal(JSON.stringify(payload).includes('service_role'), false)
})

test('la autenticación reciente solo acepta sesiones de hasta 15 minutos', () => {
  const now = 1_800_000_000
  assert.equal(hasRecentAuthentication(now - 60, now), true)
  assert.equal(hasRecentAuthentication(now - 900, now), true)
  assert.equal(hasRecentAuthentication(now - 901, now), false)
  assert.equal(hasRecentAuthentication(now + 30, now), true)
  assert.equal(hasRecentAuthentication(now + 61, now), false)
  assert.equal(hasRecentAuthentication(null, now), false)
})

function fakeToken(claims) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return encode({ alg: 'none' }) + '.' + encode(claims) + '.firma'
}

test('la hora de autenticación sale del último inicio de sesión real (amr), no de auth_time ni del refresco', () => {
  const now = 1_800_000_000
  // A refreshed token keeps the old sign-in timestamp, so it is not recent.
  const refreshed = fakeToken({ iat: now, auth_time: now, amr: [{ method: 'password', timestamp: now - 3600 }] })
  assert.equal(getTokenAuthTime(refreshed), now - 3600)
  assert.equal(hasRecentAuthentication(getTokenAuthTime(refreshed), now), false)

  const fresh = fakeToken({ amr: [{ method: 'oauth', timestamp: now - 120 }, { method: 'password', timestamp: now - 9000 }] })
  assert.equal(getTokenAuthTime(fresh), now - 120)
  assert.equal(hasRecentAuthentication(getTokenAuthTime(fresh), now), true)

  assert.equal(getTokenAuthTime(fakeToken({ auth_time: now })), null)
  assert.equal(getTokenAuthTime('no-es-un-token'), null)
})

test('un segundo factor, un enlace de recuperación o un cambio de correo no cuentan como inicio de sesión reciente', () => {
  const now = 1_800_000_000
  const oldSignIn = { method: 'password', timestamp: now - 7200 }
  for (const method of ['totp', 'mfa/phone', 'mfa/webauthn', 'recovery', 'invite', 'email_change', 'email/signup', 'token_refresh', 'anonymous', 'inventado']) {
    const token = fakeToken({ amr: [{ method, timestamp: now - 10 }, oldSignIn] })
    assert.equal(getTokenAuthTime(token), now - 7200, method)
    assert.equal(hasRecentAuthentication(getTokenAuthTime(token), now), false, method)
  }
  for (const method of ['password', 'oauth', 'otp', 'magiclink', 'sso/saml', 'web3']) {
    assert.equal(getTokenAuthTime(fakeToken({ amr: [{ method, timestamp: now - 10 }] })), now - 10, method)
  }
})

test('la eliminación exige frase exacta y correo de la cuenta sin distinguir mayúsculas', () => {
  const valid = { confirmationPhrase: 'ELIMINAR MI CUENTA', confirmationEmail: ' Persona@Example.com ', userEmail: 'persona@example.com' }
  assert.equal(hasValidDeletionConfirmation(valid), true)
  assert.equal(hasValidDeletionConfirmation({ ...valid, confirmationPhrase: 'ELIMINAR CUENTA' }), false)
  assert.equal(hasValidDeletionConfirmation({ ...valid, confirmationEmail: 'otra@example.com' }), false)
  assert.equal(hasValidDeletionConfirmation({ ...valid, confirmationEmail: '' }), false)
})


test('el CSV exporta todos los registros con BOM UTF-8 y escapa comas, comillas y saltos de línea', () => {
  const csv = buildAccountExportCsv({
    data: {
      transactions: [{
        id: 'tx-1',
        description: 'Café, "Central"\nValencia',
        amount: 12.5,
        currency_code: 'EUR',
        occurred_on: '2026-12-03',
        status: 'posted',
      }],
    },
  })
  assert.ok(csv.startsWith('\uFEFF'))
  assert.match(csv, /tabla,id,fecha,importe,moneda/)
  assert.match(csv, /"Café, ""Central""\nValencia"/)
  assert.match(csv, /"\{""id"":""tx-1""/)
})

test('el CSV neutraliza celdas que Excel podría interpretar como fórmulas', () => {
  const csv = buildAccountExportCsv({
    data: {
      transactions: [{ id: 'tx-2', description: '=HYPERLINK("https://example.com","abrir")' }],
    },
  })
  assert.match(csv, /"'=HYPERLINK\(/)
})

test('la eliminación de cuenta también limpia la caché temporal de sugerencias IA', async () => {
  const { readFile } = await import('node:fs/promises')
  const { resolve, dirname } = await import('node:path')
  const { fileURLToPath } = await import('node:url')
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const migration = await readFile(resolve(root, 'supabase/migrations/20261203211500_delete_ai_suggestion_cache.sql'), 'utf8')
  assert.match(migration, /delete from public\.ai_merchant_suggestion_cache where user_id = p_user_id/i)
  assert.match(migration, /grant execute on function public\.delete_user_finance_data\(uuid\)\s+to service_role/i)
})
