import test from 'node:test'
import assert from 'node:assert/strict'
import { ACCOUNT_EXPORT_TABLES, buildAccountExportPayload } from '../src/lib/account-data-export.js'
import { fetchAllSupabaseRows } from '../src/lib/supabase-pagination.js'
import {
  ACCOUNT_DELETION_ORDER,
  getTokenAuthTime,
  hasRecentAuthentication,
  hasValidDeletionConfirmation,
} from '../supabase/functions/delete-account/guards.js'

test('la exportación incluye los conjuntos financieros y notificaciones propios', () => {
  for (const table of [
    'accounts', 'transactions', 'transfers', 'budgets', 'debts', 'reservations',
    'fixed_payments', 'installments', 'financial_items', 'notification_capture_events',
    'notification_income_candidates', 'merchant_category_rules',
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
  assert.equal(hasRecentAuthentication(now + 61, now), false)
  assert.equal(hasRecentAuthentication(null, now), false)
})

test('la eliminación exige frase exacta y correo de la cuenta sin distinguir mayúsculas', () => {
  const valid = { confirmationPhrase: 'ELIMINAR MI CUENTA', confirmationEmail: ' Persona@Example.com ', userEmail: 'persona@example.com' }
  assert.equal(hasValidDeletionConfirmation(valid), true)
  assert.equal(hasValidDeletionConfirmation({ ...valid, confirmationPhrase: 'ELIMINAR CUENTA' }), false)
  assert.equal(hasValidDeletionConfirmation({ ...valid, confirmationEmail: 'otra@example.com' }), false)
  assert.equal(hasValidDeletionConfirmation({ ...valid, confirmationEmail: '' }), false)
})

test('la eliminación ordena primero dependencias del libro mayor y deja cuentas al final', () => {
  const index = (table) => ACCOUNT_DELETION_ORDER.indexOf(table)
  assert.ok(index('notification_capture_events') < index('transactions'))
  assert.ok(index('notification_income_candidates') < index('transactions'))
  assert.ok(index('fixed_payment_records') < index('transactions'))
  assert.ok(index('transactions') < index('accounts'))
  assert.ok(index('debts') < index('accounts'))
  assert.ok(index('reservations') < index('accounts'))
  assert.ok(index('budgets') < index('categories'))
})

test('extrae la hora de autenticación del JWT verificado y rechaza tokens inválidos', () => {
  const payload = Buffer.from(JSON.stringify({ auth_time: 1_800_000_000 })).toString('base64url')
  assert.equal(getTokenAuthTime(`header.${payload}.signature`), 1_800_000_000)
  assert.equal(getTokenAuthTime('not-a-jwt'), null)
})

test('la exportación pagina todos los registros y no se limita a las primeras 1000 filas', async () => {
  const expected = Array.from({ length: 2105 }, (_, id) => ({ id }))
  const actual = await fetchAllSupabaseRows(() => ({
    range: async (from, to) => ({ data: expected.slice(from, to + 1), error: null }),
  }))
  assert.equal(actual.length, 2105)
  assert.equal(actual[2104].id, 2104)
})
