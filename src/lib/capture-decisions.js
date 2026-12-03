import { merchantKeyFromName } from './merchant-classifier.js'

async function fingerprint(userId, captureId) {
  const bytes = new TextEncoder().encode(userId + '|' + captureId)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Store only the user's decision and privacy-minimized identifiers. Never add
 * raw text, balances, account identifiers, or movement amounts here.
 */
export async function recordCaptureDecision({
  supabase,
  userId,
  captureIds,
  merchant,
  direction,
  categoryName,
  confirmed,
  discarded = false,
}) {
  const ids = [...new Set((captureIds || []).filter(Boolean))]
  if (!userId || ids.length === 0) return { recorded: 0 }

  let recorded = 0
  for (const captureId of ids) {
    const captureFingerprint = await fingerprint(userId, captureId)
    const { data: existing, error: lookupError } = await supabase
      .from('capture_decisions')
      .select('direction_ai, category_ai')
      .eq('user_id', userId)
      .eq('capture_fingerprint', captureFingerprint)
      .maybeSingle()
    if (lookupError) throw lookupError

    const merchantKey = direction === 'expense' ? merchantKeyFromName(merchant) : ''
    const { error } = await supabase
      .from('capture_decisions')
      .upsert({
        user_id: userId,
        capture_fingerprint: captureFingerprint,
        merchant_key: merchantKey || null,
        user_confirmed: confirmed === true,
        user_discarded: discarded === true,
        final_direction: discarded ? 'unknown' : direction,
        final_category: discarded ? null : categoryName || null,
        direction_changed: Boolean(existing?.direction_ai && existing.direction_ai !== direction),
        category_changed: Boolean(
          existing?.category_ai &&
          categoryName &&
          existing.category_ai.toLocaleLowerCase('es') !== categoryName.toLocaleLowerCase('es')
        ),
        decided_at: new Date().toISOString(),
      }, { onConflict: 'user_id,capture_fingerprint' })
    if (error) throw error
    recorded += 1
  }
  return { recorded }
}
