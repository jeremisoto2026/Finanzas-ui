// Restauración de una copia de seguridad exportada desde «Tus datos» (JSON).
// Solo añade lo que falta: cuentas que no existen (por nombre) y gastos e ingresos
// que no están ya. Nunca borra ni modifica lo que ya tienes. Cada movimiento lleva
// una clave «restaurar:<id original>» para que repetir la restauración no duplique.

export const RESTORE_KEY_PREFIX = 'restaurar:'

const ACCOUNT_TYPES = new Set([
  'bank',
  'cash',
  'debit_card',
  'credit_card',
  'digital_wallet',
  'savings',
  'other',
])

const foldName = (value) =>
  String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('es-ES')

/** Lee y valida el JSON de la copia. Lanza un error en español si no sirve. */
export function parseBackupFile(text) {
  let payload
  try {
    payload = JSON.parse(String(text || ''))
  } catch {
    throw new Error('El archivo no es una copia de Finanzas válida (JSON).')
  }
  if (
    payload?.format !== 'finanzas-account-export' ||
    payload?.version !== 1 ||
    typeof payload.data !== 'object' ||
    payload.data === null
  ) {
    throw new Error(
      'Este archivo no es una copia de seguridad de Finanzas. Usa el JSON de «Exportar mis datos».',
    )
  }
  return payload
}

/**
 * Decide qué se va a restaurar.
 * @param {{ payload: any, existingAccounts: Array<{id: string, name: string}>, existingTransactionIds: Iterable<string>, existingRestoreKeys: Iterable<string> }} options
 */
export function planBackupRestore({
  payload,
  existingAccounts = [],
  existingTransactionIds = [],
  existingRestoreKeys = [],
}) {
  const data = payload?.data || {}
  const backupAccounts = Array.isArray(data.accounts) ? data.accounts : []
  const backupCategories = Array.isArray(data.categories) ? data.categories : []
  const backupTransactions = Array.isArray(data.transactions)
    ? data.transactions
    : []

  const existingByName = new Map(
    existingAccounts.map((account) => [foldName(account.name), account.id]),
  )
  const knownIds = new Set(existingTransactionIds)
  const knownKeys = new Set(existingRestoreKeys)
  const categoryNames = new Map(
    backupCategories.map((category) => [category.id, category.name]),
  )

  // Cuenta de la copia → cuenta actual (si existe con el mismo nombre).
  const accountTargets = new Map()
  const accountsToCreate = []
  for (const account of backupAccounts) {
    const name = String(account?.name || '').trim()
    if (!account?.id || !name) continue
    const existingId = existingByName.get(foldName(name))
    if (existingId) {
      accountTargets.set(account.id, { existingId })
      continue
    }
    accountTargets.set(account.id, { createFrom: account.id })
    accountsToCreate.push({
      sourceId: account.id,
      name: name.slice(0, 80),
      institution: String(account.institution || '').slice(0, 80),
      accountType: ACCOUNT_TYPES.has(account.account_type)
        ? account.account_type
        : 'bank',
      currencyCode: String(account.currency_code || 'EUR')
        .trim()
        .toUpperCase(),
      openingBalance: Number(account.opening_balance || 0),
      openingBalanceDate: account.opening_balance_date || null,
    })
  }

  const movements = []
  let alreadyPresent = 0
  let notRestorable = 0
  for (const row of backupTransactions) {
    const restorable =
      row?.status === 'posted' &&
      (row.kind === 'expense' || row.kind === 'income') &&
      accountTargets.has(row.account_id) &&
      Number(row.amount) > 0 &&
      /^\d{4}-\d{2}-\d{2}/.test(String(row.occurred_on || ''))
    if (!restorable) {
      notRestorable += 1
      continue
    }
    const key = RESTORE_KEY_PREFIX + row.id
    if (knownIds.has(row.id) || knownKeys.has(key)) {
      alreadyPresent += 1
      continue
    }
    movements.push({
      sourceId: row.id,
      sourceAccountId: row.account_id,
      kind: row.kind,
      concepto: String(row.description || 'Movimiento restaurado').slice(
        0,
        180,
      ),
      monto: Number(row.amount),
      fecha: String(row.occurred_on).slice(0, 10),
      categoria:
        categoryNames.get(row.category_id) ||
        (row.kind === 'income' ? 'Otros ingresos' : 'Otros gastos'),
      idempotencyKey: key,
    })
  }
  movements.sort((a, b) => a.fecha.localeCompare(b.fecha))

  return {
    exportedAt: payload?.exportedAt || null,
    accountTargets,
    accountsToCreate,
    movements,
    expenses: movements.filter((item) => item.kind === 'expense').length,
    incomes: movements.filter((item) => item.kind === 'income').length,
    alreadyPresent,
    notRestorable,
  }
}
