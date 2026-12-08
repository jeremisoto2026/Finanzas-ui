// Review rules for movements captured in a currency other than the account's.
// Nothing is converted automatically: the user types what the bank actually
// charged in the account's currency, and the original amount is kept as a note.

export function normalizeCurrencyCode(value, fallback = 'EUR') {
  const code = String(value ?? '')
    .trim()
    .toUpperCase()
  return /^[A-Z]{3}$/.test(code) ? code : fallback
}

export function isForeignCurrency(captureCurrency, accountCurrency = 'EUR') {
  return (
    normalizeCurrencyCode(captureCurrency) !==
    normalizeCurrencyCode(accountCurrency)
  )
}

function formatMoney(amount, currencyCode) {
  try {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      useGrouping: 'always',
      currency: currencyCode,
    }).format(Number(amount))
  } catch {
    return Number(amount).toFixed(2).replace('.', ',') + ' ' + currencyCode
  }
}

function formatPlain(amount) {
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount))
}

/** Warning shown in the review card, or null when the currencies match. */
export function foreignCurrencyWarning({
  kind = 'expense',
  amount,
  currencyCode,
  accountCurrency = 'EUR',
}) {
  if (!isForeignCurrency(currencyCode, accountCurrency)) return null
  const code = normalizeCurrencyCode(currencyCode)
  const account = normalizeCurrencyCode(accountCurrency)
  const label = kind === 'income' ? 'Ingreso' : 'Pago'
  const shown = Number(amount) > 0 ? ` (${formatMoney(amount, code)})` : ''
  return `${label} en ${code}${shown}. Tu cuenta está en ${account}. Escribe el importe en ${account} que figura en tu banco.`
}

/** Note saved with the transaction so the original amount is not lost. */
export function originalAmountNote({
  amount,
  currencyCode,
  accountCurrency = 'EUR',
}) {
  if (
    !isForeignCurrency(currencyCode, accountCurrency) ||
    !(Number(amount) > 0)
  )
    return null
  return `Original: ${formatPlain(amount)} ${normalizeCurrencyCode(currencyCode)}`
}

export function appendNote(base, note) {
  const parts = [String(base ?? '').trim(), String(note ?? '').trim()].filter(
    Boolean,
  )
  return parts.length > 0 ? parts.join(' · ') : null
}

/**
 * Value of the amount field. A foreign-currency capture is never prefilled:
 * its number is in another currency and must not be saved as euros.
 */
export function reviewAmountValue({
  selection,
  amount,
  currencyCode,
  accountCurrency = 'EUR',
}) {
  if (selection != null) return selection
  if (isForeignCurrency(currencyCode, accountCurrency)) return ''
  return Number(amount) > 0 ? String(amount) : ''
}

/** True while a foreign-currency capture still lacks the amount in the account's currency. */
export function needsAccountCurrencyAmount({
  selection,
  currencyCode,
  accountCurrency = 'EUR',
}) {
  if (!isForeignCurrency(currencyCode, accountCurrency)) return false
  return String(selection ?? '').trim() === ''
}
