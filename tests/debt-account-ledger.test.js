import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('crear un préstamo "Me deben" exige cuenta y registra un gasto atómico', async () => {
  const [page, api, migration] = await Promise.all([
    read('../src/pages/Deudas.jsx'),
    read('../api/deudas.js'),
    read(
      '../supabase/migrations/20261125170000_debt_creation_account_ledger.sql',
    ),
  ])
  assert.match(page, /Cuenta desde la que prestaste el dinero/)
  assert.match(page, /accountId: form\.accountId/)
  assert.match(api, /register_debt_creation/)
  assert.match(migration, /'expense', 'posted'/)
  assert.match(
    migration,
    /external_source, external_reference, idempotency_key/,
  )
  assert.match(migration, /for update/)
})

test('crear una deuda "Yo debo" exige la cuenta receptora y registra un ingreso atómico', async () => {
  const [page, api, edge, migration] = await Promise.all([
    read('../src/pages/Deudas.jsx'),
    read('../api/deudas.js'),
    read('../supabase/functions/finance-management-write/index.ts'),
    read(
      '../supabase/migrations/20261201203624_debt_received_creation_ledger.sql',
    ),
  ])
  assert.match(page, /Cuenta donde recibiste el dinero/)
  assert.match(page, /accountId: form\.accountId/)
  assert.match(page, /ingreso por el importe original y aumentará el saldo/)
  assert.match(api, /\['receivable', 'payable'\]/)
  assert.match(api, /Préstamos recibidos/)
  assert.match(api, /validateDateOnly\(body\.occurredOn,/)
  assert.match(api, /validateDateOnly\(body\.dueOn,/)
  assert.match(api, /categoryKind = isReceivable \? 'expense' : 'income'/)
  assert.match(edge, /debtCreationCategoryId\(db, userId, direction\)/)
  assert.match(
    edge,
    /const targetDirection = receivable \? "expense" : "income"/,
  )
  assert.match(
    edge,
    /async function debtCreationCategoryId[\s\S]*?db\.rpc\("get_or_create_category"/,
  )
  assert.match(edge, /p_direction: targetDirection/)
  assert.ok(
    migration.includes('v_transaction_kind := case') &&
      migration.includes("else 'income'::public.transaction_kind"),
  )
  assert.match(migration, /account_id\s*\) values[\s\S]*p_account_id/)
  assert.match(
    migration,
    /external_source, external_reference, idempotency_key/,
  )
})

test('el registro de cobros y pagos parciales sigue usando cuenta e idempotencia', async () => {
  const [page, migration] = await Promise.all([
    read('../src/pages/Deudas.jsx'),
    read('../supabase/migrations/20261116162500_financial_ledger_actions.sql'),
  ])
  assert.match(page, /Cuenta donde recibiste el dinero/)
  assert.match(page, /Cuenta desde la que realizaste el pago/)
  assert.match(page, /idempotencyKey: idempotencyKey\(debt\.id\)/)
  assert.match(migration, /register_debt_settlement/)
  assert.match(migration, /v_debt\.direction = 'receivable' then 'income'/)
  assert.match(migration, /else 'expense'::public\.transaction_kind/)
})
