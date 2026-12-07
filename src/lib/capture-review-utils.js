const hasSuggestedAmount = (item) => item.suggested_amount != null

/**
 * Groups notification events that represent the same bank movement.
 * Pairing across two authorized apps prevents a mirrored notification from
 * appearing twice in the review inbox.
 *
 * @param {Array<Record<string, any>>} events
 */
export function groupRemoteEvents(events = []) {
  const groups = new Map()
  for (const event of events) {
    const key = event.pair_key || event.id
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(event)
  }

  return [...groups.values()]
    .map((items) => {
      const first = items[0]
      const sources = [...new Set(items.map((item) => item.source_app))]
      const suggestedItem = items.find(hasSuggestedAmount)
      const suggestedAmount = suggestedItem?.suggested_amount ?? null
      const parserAmount =
        first.parsed_amount == null ? null : Number(first.parsed_amount)
      return {
        id: first.pair_key || first.id,
        accountId: items.find((item) => item.account_id)?.account_id || null,
        merchant:
          first.parsed_merchant ||
          first.notification_title ||
          'Comercio no identificado',
        amount: parserAmount,
        suggestedAmount,
        amountSource: first.amount_source || 'parser',
        amountMismatch: items.some((item) => item.amount_mismatch === true),
        currencyCode: String(first.currency_code || 'EUR').trim(),
        occurredAt: first.occurred_at,
        sources,
        categorySuggestion: first.category_suggestion || null,
        eventIds: items.map((item) => item.id),
        accountLabel:
          items.find((item) => item.account_label)?.account_label || null,
        paymentChannel: first.payment_channel || null,
        ownTransferHint: items.some((item) => item.own_transfer_hint === true),
        isPaired:
          sources.length > 1 || items.some((item) => item.status === 'paired'),
      }
    })
    .sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
    )
}

/**
 * Cuenta que la detección ya conoce para un movimiento: la que trae el aviso
 * o, si no, la cuenta vinculada a la app del banco que lo envió. Devuelve ''
 * si no hay ninguna o si las apps apuntan a cuentas distintas.
 *
 * @param {{ detectedAccountId?: string | null, sources?: string[], accountMappings?: Array<Record<string, any>>, accounts?: Array<{ id: string }> }} options
 */
export function resolveDetectedAccountId({
  detectedAccountId = null,
  sources = [],
  accountMappings = [],
  accounts = [],
} = {}) {
  const exists = (id) =>
    Boolean(id) && accounts.some((account) => account.id === id)
  if (exists(detectedAccountId)) return detectedAccountId
  const mapped = [
    ...new Set(
      accountMappings
        .filter(
          (mapping) =>
            mapping.is_active !== false && sources.includes(mapping.source_app),
        )
        .map((mapping) => mapping.account_id)
        .filter(exists),
    ),
  ]
  return mapped.length === 1 ? mapped[0] : ''
}
