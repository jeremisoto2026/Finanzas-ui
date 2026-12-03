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
