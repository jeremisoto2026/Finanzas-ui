import { normalizeAccountType } from './account-types.js'

// Métodos que tienen sentido según el tipo de cuenta. Con uno solo, la app
// lo pone sola y no pregunta.
const EXPENSE_METHODS = {
  cash: ['Efectivo'],
  debit_card: ['Tarjeta'],
  credit_card: ['Tarjeta'],
  bank: ['Tarjeta', 'Transferencia', 'Bizum'],
  digital_wallet: ['Tarjeta', 'Bizum', 'Transferencia'],
  savings: ['Transferencia'],
  other: ['Tarjeta', 'Transferencia', 'Bizum', 'Efectivo'],
}

const INCOME_METHODS = {
  cash: ['Efectivo'],
  debit_card: ['Transferencia', 'Bizum'],
  credit_card: ['Transferencia'],
  bank: ['Transferencia', 'Bizum', 'Ingreso en cajero'],
  digital_wallet: ['Transferencia', 'Bizum'],
  savings: ['Transferencia'],
  other: ['Transferencia', 'Bizum', 'Efectivo', 'Tarjeta'],
}

/** Métodos posibles para una cuenta; `kind` es 'expense' o 'income'. */
export function methodsForAccount(account, kind = 'expense') {
  const table = kind === 'income' ? INCOME_METHODS : EXPENSE_METHODS
  const type = normalizeAccountType(
    account?.accountType ?? account?.account_type,
  )
  return table[type] || table.other
}

/**
 * Método al elegir una cuenta: el último usado con esa cuenta si sigue siendo
 * válido; si no, el primero posible.
 */
export function pickMethodForAccount(account, kind, remembered) {
  const options = methodsForAccount(account, kind)
  return options.includes(remembered) ? remembered : options[0]
}

const storageKey = (kind, suffix) => `finanzas:${kind}:${suffix}`

function readStorage(key) {
  try {
    return window.localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function writeStorage(key, value) {
  try {
    if (value) window.localStorage.setItem(key, value)
  } catch {
    // Sin almacenamiento local no se recuerda; no pasa nada.
  }
}

export const rememberedAccountId = (kind) =>
  readStorage(storageKey(kind, 'ultima-cuenta'))
export const rememberedMethod = (kind, accountId) =>
  readStorage(storageKey(kind, 'metodo:' + accountId))

/** Guarda la cuenta y el método usados para proponerlos la próxima vez. */
export function rememberAccountMethod(kind, accountId, method) {
  if (!accountId) return
  writeStorage(storageKey(kind, 'ultima-cuenta'), accountId)
  writeStorage(storageKey(kind, 'metodo:' + accountId), method)
}
