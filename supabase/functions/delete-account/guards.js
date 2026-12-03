export const ACCOUNT_DELETION_ORDER = Object.freeze([
  'notification_capture_events',
  'notification_income_candidates',
  'fixed_payment_records',
  'installments',
  'account_notification_sources',
  'merchant_category_rules',
  'transactions',
  'transfers',
  'fixed_payments',
  'installment_plans',
  'merchant_lookup_cache',
  'notifications',
  'notification_preferences',
  'push_subscriptions',
  'fcm_push_tokens',
  'financial_items',
  'debts',
  'reservations',
  'budgets',
  'monthly_closings',
  'import_batches',
  'user_api_rate_limits',
  'accounts',
  'categories',
])

export function hasRecentAuthentication(authTime, nowSeconds, maxAgeSeconds = 15 * 60) {
  return Number.isFinite(authTime) &&
    Number.isFinite(nowSeconds) &&
    authTime <= nowSeconds + 60 &&
    nowSeconds - authTime >= 0 &&
    nowSeconds - authTime <= maxAgeSeconds
}

export function hasValidDeletionConfirmation({ confirmationPhrase, confirmationEmail, userEmail }) {
  return confirmationPhrase === 'ELIMINAR MI CUENTA' &&
    typeof confirmationEmail === 'string' &&
    confirmationEmail.trim().toLocaleLowerCase('es') === String(userEmail || '').toLocaleLowerCase('es') &&
    confirmationEmail.trim().length > 0
}

export function getTokenAuthTime(token) {
  try {
    const payload = String(token || '').split('.')[1]
    if (!payload) return null
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')))
    return Number.isFinite(Number(claims.auth_time)) ? Number(claims.auth_time) : null
  } catch {
    return null
  }
}
