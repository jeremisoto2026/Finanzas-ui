/**
 * Task 7.11: the in-app synchronisation sends the body built by the native
 * NotificationSyncPayload, the same one the background worker sends. This function only
 * validates the native result; it never adds, removes or rewrites fields.
 */
export function syncRequestBodyFromNative(nativeResult) {
  if (!nativeResult?.hasPending) return null
  const payload = nativeResult.payload
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    return null
  const captures = Array.isArray(payload.captures) ? payload.captures : []
  const incomeCandidates = Array.isArray(payload.incomeCandidates)
    ? payload.incomeCandidates
    : []
  if (captures.length === 0 && incomeCandidates.length === 0) return null
  return payload
}
