// Shared decision helper used by the notification AI pipeline.
// A merchant suggestion is only requested when explicit consent exists and
// no earlier classification source has already supplied a category.
export function shouldRequestMerchantSuggestion({
  hasConsent,
  direction,
  notificationCategoryId,
  savedRuleCategoryId,
  deviceCategoryId,
  deterministicCategoryId,
  cachedSuggestionCategoryId,
}) {
  return hasConsent === true &&
    direction === 'expense' &&
    !notificationCategoryId &&
    !savedRuleCategoryId &&
    !deviceCategoryId &&
    !deterministicCategoryId &&
    !cachedSuggestionCategoryId
}
