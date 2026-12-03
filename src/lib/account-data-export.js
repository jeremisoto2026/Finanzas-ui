export const ACCOUNT_EXPORT_TABLES = Object.freeze([
  'accounts',
  'categories',
  'import_batches',
  'transfers',
  'transactions',
  'fixed_payments',
  'fixed_payment_records',
  'installment_plans',
  'installments',
  'debts',
  'reservations',
  'budgets',
  'monthly_closings',
  'financial_items',
  'notification_preferences',
  'notifications',
  'account_notification_sources',
  'merchant_category_rules',
  'merchant_lookup_cache',
  'notification_capture_events',
  'notification_income_candidates',
])

export function buildAccountExportPayload({ user, profile, data, exportedAt = new Date().toISOString() }) {
  return {
    format: 'finanzas-account-export',
    version: 1,
    exportedAt,
    account: {
      id: user.id,
      email: user.email || null,
      createdAt: user.created_at || null,
    },
    profile: profile || null,
    data,
    excluded: [
      'credenciales',
      'sesiones de autenticación',
      'tokens de notificaciones push',
      'claves de proveedores',
    ],
  }
}
