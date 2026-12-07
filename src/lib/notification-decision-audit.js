/**
 * Stores only the outcome of a user's review. The fingerprint is an opaque,
 * per-user hash; notification text, merchant, amount and account data are
 * deliberately excluded.
 */
export async function recordNotificationDecisionResolution({
  supabase,
  userId,
  fingerprint,
  direction,
  category = null,
  discarded = false,
}) {
  if (!supabase || !userId || !fingerprint) return false
  if (!['income', 'expense', 'ignored'].includes(direction)) {
    throw new TypeError('Dirección de revisión no válida.')
  }
  if (discarded !== (direction === 'ignored')) {
    throw new TypeError('El descarte debe coincidir con una decisión ignorada.')
  }

  const safeCategory =
    direction === 'ignored'
      ? null
      : typeof category === 'string'
        ? category.trim().slice(0, 120) || null
        : null

  const { data, error } = await supabase
    .from('notification_capture_decisions')
    .update({
      final_direction: direction,
      final_category: safeCategory,
      discarded,
      resolved_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('capture_fingerprint', fingerprint)
    .select('id')
    .maybeSingle()

  if (error) {
    // Audit telemetry must never prevent a user-approved movement from being saved.
    console.warn('No se pudo actualizar la auditoría de la captura.')
    return false
  }
  // No row is expected for deterministic captures that were never sent to AI.
  return Boolean(data?.id)
}
