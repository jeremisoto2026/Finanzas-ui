/**
 * Parse a user-entered euro amount with Spanish or international decimal separator.
 * Returns a two-decimal positive amount or null when the value is invalid.
 */
export function parsePositiveIncomeAmount(value) {
  const normalized = String(value ?? '')
    .trim()
    .replace(/\s/g, '')
    .replace(',', '.')
  if (!normalized || !/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null

  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed <= 0) return null
  return Math.round((parsed + Number.EPSILON) * 100) / 100
}
