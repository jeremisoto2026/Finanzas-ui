const CASH_ACCOUNT_TYPE_ALIASES = new Set([
  'cash',
  'efectivo',
  'cash_account',
  'cuenta_efectivo',
])

export function normalizeAccountType(value) {
  const normalized = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
  return CASH_ACCOUNT_TYPE_ALIASES.has(normalized) ? 'cash' : normalized
}

export function isCashAccount(account) {
  return (
    normalizeAccountType(account?.accountType ?? account?.account_type) ===
    'cash'
  )
}
