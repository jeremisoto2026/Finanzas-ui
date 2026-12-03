const removeAccents = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')

export function normalizeMerchantName(value) {
  return removeAccents(value)
    .normalize('NFKC')
    .toUpperCase()
    .replace(/(?<=\p{L})-(?=\p{L})/gu, '')
    .replace(/\b(?:COMPRA|TARJETA|PAGO|PAGADO|PAYMENT|CONTACTLESS|TPV|POS|REVOLUT|GOOGLE|WALLET)\b/g, ' ')
    .replace(/\b\d{2,}\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

export function merchantKeyFromName(value) {
  return normalizeMerchantName(value).replace(/\s/g, '-').slice(0, 120)
}
\nexport const normalizeMerchantKey = merchantKeyFromName\n