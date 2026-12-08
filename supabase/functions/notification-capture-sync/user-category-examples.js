const MAX_EXAMPLES = 20
const UNSAFE_EXAMPLE = /ignore previous instructions|ignora las instrucciones|system prompt|actua como|act[uú]a como|clasifica como/i

/**
 * Builds up to 20 merchant → category pairs from rules the user confirmed, most recent first.
 * Only merchant names and category names are returned: never amounts, dates, accounts or
 * notification text. Used as few-shot preferences in the AI prompt (task 7.8).
 */
export function buildUserCategoryExamples({ rules, categories, limit = MAX_EXAMPLES }) {
  const categoryNames = new Map((categories || []).map((category) => [category?.id, String(category?.name || "").trim()]))
  const seen = new Set()
  const examples = []
  const sorted = [...(rules || [])].sort((left, right) =>
    String(right?.updated_at || "").localeCompare(String(left?.updated_at || ""))
  )
  for (const rule of sorted) {
    if (examples.length >= Math.min(MAX_EXAMPLES, Math.max(0, limit))) break
    if (rule?.source !== "user" || Number(rule?.confidence || 0) < 0.9) continue
    const category = categoryNames.get(rule.category_id)
    const merchant = String(rule.merchant_name || "")
      .replace(/\d+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60)
    if (!category || merchant.length < 2 || UNSAFE_EXAMPLE.test(merchant)) continue
    const key = merchant.toLocaleLowerCase("es")
    if (seen.has(key)) continue
    seen.add(key)
    examples.push({ merchant, category })
  }
  return examples
}
