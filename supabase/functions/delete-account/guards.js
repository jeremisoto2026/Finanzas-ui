const CLOCK_SKEW_SECONDS = 60

export function hasRecentAuthentication(authTime, nowSeconds, maxAgeSeconds = 15 * 60) {
  if (!Number.isFinite(authTime) || !Number.isFinite(nowSeconds)) return false
  const age = nowSeconds - authTime
  // A token minted a few seconds "in the future" by another clock is still fresh.
  return age >= -CLOCK_SKEW_SECONDS && age <= maxAgeSeconds
}

export function hasValidDeletionConfirmation({ confirmationPhrase, confirmationEmail, userEmail }) {
  return confirmationPhrase === 'ELIMINAR MI CUENTA' &&
    typeof confirmationEmail === 'string' &&
    confirmationEmail.trim().toLocaleLowerCase('es') === String(userEmail || '').toLocaleLowerCase('es') &&
    confirmationEmail.trim().length > 0
}

function decodeClaims(token) {
  const payload = String(token || '').split('.')[1]
  if (!payload) return null
  const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')))
}

// Only real sign-ins count. A second factor (totp, phone, webauthn), a recovery or invite
// link, an email change or a refresh can be produced from an existing session, so a
// stolen session must not be able to use them to look "recent".
const SIGN_IN_METHODS = new Set(['password', 'oauth', 'otp', 'magiclink', 'sso/saml', 'web3'])

/**
 * Returns when the person last proved who they are (password, Google, magic link…), in
 * seconds. Supabase records each sign-in in the `amr` claim with its own timestamp, and a
 * token refresh keeps those timestamps, so a refreshed old session is not "recent".
 * The token must already be verified (auth.getUser) before trusting its claims.
 */
export function getTokenAuthTime(token) {
  try {
    const claims = decodeClaims(token)
    const methods = Array.isArray(claims?.amr) ? claims.amr : []
    const timestamps = methods
      .filter((entry) => entry && SIGN_IN_METHODS.has(entry.method))
      .map((entry) => Number(entry.timestamp))
      .filter((value) => Number.isFinite(value) && value > 0)
    return timestamps.length ? Math.max(...timestamps) : null
  } catch {
    return null
  }
}
