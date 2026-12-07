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
  'ai_merchant_suggestion_cache',
  'notification_capture_events',
  'notification_income_candidates',
])

export function buildAccountExportPayload({
  user,
  profile,
  data,
  exportedAt = new Date().toISOString(),
}) {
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

export function buildAccountExportCsv(payload) {
  const columns = [
    'tabla',
    'id',
    'fecha',
    'importe',
    'moneda',
    'descripcion',
    'cuenta',
    'categoria',
    'estado',
    'datos_json',
  ]
  const rows = [columns]
  for (const [table, records] of Object.entries(payload.data || {})) {
    if (!Array.isArray(records)) continue
    for (const record of records) {
      const account =
        record.account_name ||
        record.account_label ||
        (record.from_account_id && record.to_account_id
          ? `${record.from_account_id} → ${record.to_account_id}`
          : record.account_id || '')
      rows.push([
        table,
        record.id || '',
        record.occurred_on ||
          record.occurred_at ||
          record.paid_on ||
          record.due_on ||
          record.next_due_on ||
          record.reserved_on ||
          record.effective_on ||
          record.period_start ||
          record.start_on ||
          record.imported_at ||
          record.closed_at ||
          record.created_at ||
          record.cached_at ||
          '',
        record.amount ??
          record.planned_amount ??
          record.original_amount ??
          record.outstanding_amount ??
          record.total_amount ??
          '',
        record.currency_code || record.currency || '',
        record.description ||
          record.name ||
          record.title ||
          record.merchant_name ||
          record.notification_title ||
          record.source_label ||
          record.reason ||
          record.query_name ||
          record.item_kind ||
          '',
        account,
        record.category_name ||
          record.suggested_category ||
          record.category_suggestion ||
          record.category_id ||
          '',
        record.status || '',
        JSON.stringify(record),
      ])
    }
  }

  const escapeCell = (value) => {
    const raw = String(value ?? '')
    const text = /^[\t\r ]*[=+@-]/.test(raw) ? "'" + raw : raw
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
  }
  return (
    '\uFEFF' + rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')
  )
}
