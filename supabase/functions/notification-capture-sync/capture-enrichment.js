// Task 7.11: the background worker and the in-app sync can send the same capture more than
// once. Rows are inserted with ignoreDuplicates, so a later sync that does have an AI analysis
// (for example after the first attempt timed out) may only *complete* a row that is still
// pending review and was never analysed. Reviewed rows (posted, ignored, paired) never change,
// and the parser amount, account, status and links are never part of the patch.

export const EXPENSE_ENRICHMENT_FIELDS = Object.freeze([
  "notification_title",
  "notification_text",
  "parsed_merchant",
  "category_id",
  "category_suggestion",
  "suggested_amount",
  "amount_source",
  "amount_mismatch",
  "ai_analyzed_at",
])

export const INCOME_ENRICHMENT_FIELDS = Object.freeze([
  "reason",
  "suggested_category",
  "classification_confidence",
  "classification_source",
  "suggested_amount",
  "amount_source",
  "amount_mismatch",
  "ai_analyzed_at",
])

/**
 * Returns `{ match, patch }` for every new row that carries an AI analysis.
 * `match` identifies the existing row by its unique key; the caller must also require
 * `status = 'needs_review'` and `ai_analyzed_at is null` in the update.
 */
export function buildEnrichmentUpdates(rows, { fields, keyFields }) {
  return (rows || [])
    .filter((row) => row && row.ai_analyzed_at && row.status === "needs_review")
    .map((row) => ({
      match: Object.fromEntries(keyFields.map((field) => [field, row[field]])),
      patch: Object.fromEntries(fields.filter((field) => field in row).map((field) => [field, row[field]])),
    }))
    .filter((item) => keyFields.every((field) => item.match[field] != null))
}

/** Applies the updates with the guards that protect reviewed or already analysed rows. */
export async function applyEnrichmentUpdates(supabase, table, userId, updates) {
  let completed = 0
  for (const { match, patch } of updates) {
    let query = supabase.from(table).update(patch).eq("user_id", userId)
    for (const [field, value] of Object.entries(match)) query = query.eq(field, value)
    const { data, error } = await query.eq("status", "needs_review").is("ai_analyzed_at", null).select("id")
    if (error) throw error
    completed += data?.length || 0
  }
  return completed
}
