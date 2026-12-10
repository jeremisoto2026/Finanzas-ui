export {
  normalizeMerchantName,
  merchantKeyFromName,
  normalizeMerchantKey,
} from '../../supabase/functions/_shared/merchant-normalizer.js'

/**
 * Key the web used before 1.0.59 (only «GOOGLE WALLET» together was dropped and hyphens
 * became separators). Rules saved back then keep it, so lookups try it after the new key.
 */
export function legacyMerchantKeyFromName(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(
      /\b(?:COMPRA|TARJETA|PAGO|PAGADO|PAYMENT|CONTACTLESS|TPV|POS|REVOLUT|GOOGLE\s+WALLET)\b/g,
      ' ',
    )
    .replace(/\b\d{2,}\b/g, ' ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 120)
}
