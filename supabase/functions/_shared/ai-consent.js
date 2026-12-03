/**
 * Fail-closed check for user consent to send financial text or category names
 * to an external AI provider.
 */
export function hasAiProcessingConsent(profile) {
  return profile?.ai_processing_consent === true
}
