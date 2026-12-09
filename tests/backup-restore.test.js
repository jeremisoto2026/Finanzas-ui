import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseBackupFile,
  planBackupRestore,
} from '../src/lib/backup-restore.js'

const payload = {
  format: 'finanzas-account-export',
  version: 1,
  exportedAt: '2026-12-01T10:00:00Z',
  data: {
    accounts: [
      {
        id: 'a-bbva',
        name: 'BBVA',
        account_type: 'bank',
        currency_code: 'EUR',
        opening_balance: '100.00',
        opening_balance_date: '2026-01-01',
      },
      {
        id: 'a-cash',
        name: 'Efectivo',
        account_type: 'cash',
        currency_code: 'EUR',
        opening_balance: '20.00',
      },
    ],
    categories: [{ id: 'c-super', name: 'Supermercado' }],
    transactions: [
      {
        id: 't1',
        account_id: 'a-bbva',
        category_id: 'c-super',
        kind: 'expense',
        status: 'posted',
        amount: '12.50',
        occurred_on: '2026-11-03',
        description: 'Mercadona',
      },
      {
        id: 't2',
        account_id: 'a-cash',
        category_id: null,
        kind: 'income',
        status: 'posted',
        amount: '50.00',
        occurred_on: '2026-11-01',
        description: 'Bizum',
      },
      {
        id: 't3',
        account_id: 'a-bbva',
        kind: 'expense',
        status: 'void',
        amount: '5.00',
        occurred_on: '2026-11-04',
        description: 'Anulado',
      },
      {
        id: 't4',
        account_id: 'a-bbva',
        kind: 'transfer_out',
        status: 'posted',
        amount: '5.00',
        occurred_on: '2026-11-04',
        description: 'Traspaso',
      },
      {
        id: 't5',
        account_id: 'a-bbva',
        kind: 'expense',
        status: 'posted',
        amount: '9.99',
        occurred_on: '2026-11-05',
        description: 'Ya existe',
      },
      {
        id: 't6',
        account_id: 'a-bbva',
        kind: 'expense',
        status: 'posted',
        amount: '1.00',
        occurred_on: '2026-11-06',
        description: 'Restaurado antes',
      },
    ],
  },
}

test('rechaza archivos que no son una copia de Finanzas', () => {
  assert.throws(() => parseBackupFile('no es json'), /no es una copia/)
  assert.throws(() => parseBackupFile('{"format":"otro"}'), /no es una copia/)
  assert.equal(parseBackupFile(JSON.stringify(payload)).version, 1)
})

test('solo añade cuentas y movimientos que faltan, sin duplicar', () => {
  const plan = planBackupRestore({
    payload,
    existingAccounts: [{ id: 'mine-bbva', name: ' bbva ' }],
    existingTransactionIds: ['t5'],
    existingRestoreKeys: ['restaurar:t6'],
  })
  assert.deepEqual(plan.accountTargets.get('a-bbva'), {
    existingId: 'mine-bbva',
  })
  assert.equal(plan.accountsToCreate.length, 1)
  assert.equal(plan.accountsToCreate[0].name, 'Efectivo')
  assert.equal(plan.accountsToCreate[0].accountType, 'cash')
  assert.deepEqual(
    plan.movements.map((item) => item.sourceId),
    ['t2', 't1'],
  )
  assert.equal(plan.movements[1].categoria, 'Supermercado')
  assert.equal(plan.movements[0].categoria, 'Otros ingresos')
  assert.equal(plan.movements[1].idempotencyKey, 'restaurar:t1')
  assert.equal(plan.expenses, 1)
  assert.equal(plan.incomes, 1)
  assert.equal(plan.alreadyPresent, 2)
  assert.equal(plan.notRestorable, 2)
})
