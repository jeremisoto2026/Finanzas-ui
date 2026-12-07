// Reads optional columns added by a recent migration without breaking the page
// when the frontend is deployed before that migration reaches the database.

export function isMissingColumnError(error) {
  if (!error) return false
  if (error.code === '42703' || error.code === 'PGRST204') return true
  return /column .* does not exist/i.test(String(error.message || ''))
}

/**
 * runQuery(columns) must return a Supabase result ({ data, error }).
 * It is called with base + optional columns first and, only if the database
 * does not know an optional column yet, once more with the base columns.
 */
export async function selectWithOptionalColumns(
  runQuery,
  baseColumns,
  optionalColumns = [],
) {
  if (optionalColumns.length === 0) return runQuery(baseColumns)
  const result = await runQuery([baseColumns, ...optionalColumns].join(', '))
  if (!isMissingColumnError(result?.error)) return result
  return runQuery(baseColumns)
}
