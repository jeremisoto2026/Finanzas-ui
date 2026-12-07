/**
 * Parse an account balance entered with Spanish or international separators.
 * Supports cents, grouped thousands and negative balances/overdrafts.
 */
export function parseAccountBalance(value) {
  let normalized = String(value ?? '')
    .trim()
    .replace(/[\p{Sc}\s\u00a0]/gu, '')
  if (!normalized) return null

  const comma = normalized.lastIndexOf(',')
  const dot = normalized.lastIndexOf('.')
  if (comma >= 0 && dot >= 0) {
    const decimalSeparator = comma > dot ? ',' : '.'
    const thousandsSeparator = decimalSeparator === ',' ? /\./g : /,/g
    normalized = normalized.replace(thousandsSeparator, '')
    normalized = normalized.replace(decimalSeparator, '.')
  } else if (comma >= 0 || dot >= 0) {
    const separator = comma >= 0 ? ',' : '.'
    const parts = normalized.split(separator)
    if (parts.length > 2) {
      if (parts.slice(1).every((part) => part.length === 3)) {
        normalized = parts.join('')
      } else {
        return null
      }
    } else {
      const decimalDigits = parts[1]?.length ?? 0
      if (decimalDigits === 0) return null
      if (decimalDigits === 3) {
        normalized = parts.join('')
      } else if (decimalDigits <= 2) {
        normalized = parts.join('.')
      } else {
        return null
      }
    }
  }

  if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) return null
  const amount = Number(normalized)
  if (!Number.isFinite(amount) || Math.abs(amount) > 999999999999) return null
  return (
    Math.round((amount + Math.sign(amount || 1) * Number.EPSILON) * 100) / 100
  )
}

export function formatAccountBalanceInput(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return ''
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(amount)
}

export function accountBalanceNeedsUpdate(currentBalance, desiredBalance) {
  const current = Number(currentBalance)
  const desired = Number(desiredBalance)
  if (!Number.isFinite(current) || !Number.isFinite(desired)) return true
  return (
    Math.round((current + Number.EPSILON) * 100) !==
    Math.round((desired + Number.EPSILON) * 100)
  )
}
