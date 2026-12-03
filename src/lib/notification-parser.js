import { classifyKnownMerchant, merchantKeyFromName } from './merchant-classifier.js'

function parseLocalizedAmount(value) {
  const source = String(value || '').replace(/\s/g, '')
  if (!source) return null

  let normalized = source
  if (source.includes(',')) {
    normalized = source.replace(/\./g, '').replace(',', '.')
  } else if ((source.match(/\./g) || []).length > 1) {
    const lastDot = source.lastIndexOf('.')
    normalized = source.slice(0, lastDot).replace(/\./g, '') + source.slice(lastDot)
  }

  const amount = Number(normalized)
  if (!Number.isFinite(amount) || amount <= 0) return null
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

function cleanMerchant(value) {
  return String(value || '')
    .split(/\r?\n|saldo del pocket|saldo disponible|⚠|🔨|⚒|🛒/iu)[0]
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:–—-]+|[\s:–—-]+$/g, '')
    .trim()
    .slice(0, 160)
}

function categoryForMerchant(merchant, categories = []) {
  const available = (name) => categories.find(
    (item) => String(item).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() ===
      String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  ) || null

  if (/\b(supermercado|hipermercado|supermarket|grocery)\b/i.test(merchant)) {
    const category = available('Alimentación')
    return category ? {
      category,
      confidence: 0.96,
      reason: 'El nombre de la notificación identifica expresamente un supermercado.',
    } : null
  }

  const known = classifyKnownMerchant(merchant, categories)
  return known ? {
    category: known.category,
    confidence: known.confidence,
    reason: known.reason,
  } : null
}

/**
 * Parses only the payment notification formats supplied by the user.
 * The Pocket balance is intentionally never treated as a transaction amount.
 */
export function parsePaymentNotification({ sourceApp, title = '', text = '', occurredAt = null }, categories = []) {
  const app = String(sourceApp || '').trim().toLowerCase()
  const heading = String(title || '').trim()
  const body = String(text || '').trim()
  const combined = [heading, body].filter(Boolean).join('\n')

  if (/\\b(has\\s+retirado|retirada\\s+de\\s+efectivo|cash\\s+withdrawal|withdrawal\\s+at\\s+an\\s+atm|ingreso\\s+de\\s+efectivo|cash\\s+deposit)\\b/i.test(combined)) {
    return { isPayment: false, reason: 'Retirada o ingreso de efectivo: no es una compra.' }
  }

  if (/\\b(rechazad[oa]|denegad[oa]|declined|rejected|failed|cancelad[oa]|cancelled|canceled|sin realizar|no se ha realizado)\\b/i.test(combined) &&
      !/\\b(reembolsad[oa]|reembolso abonado|refund(?:ed)? to your account)\\b/i.test(combined)) {
    return { isPayment: false, reason: 'Operación fallida o cancelada.' }
  }

  if (!['revolut', 'bbva'].includes(app)) {
    return { isPayment: false, reason: 'Aplicación no admitida.' }
  }

  let amount = null
  let merchant = ''
  let accountLabel = null

  if (app === 'revolut') {
    accountLabel = 'Revolut'
    const match = body.match(/has\s+pagado\s+([\d.,]+)\s*(?:€|EUR)\s+en\s+(.+?)(?=\r?\n|saldo del pocket|saldo disponible|⚠|🔨|⚒|$)/iu)
    if (match) {
      amount = parseLocalizedAmount(match[1])
      merchant = cleanMerchant(match[2])
    }

    if (!merchant && heading) merchant = cleanMerchant(heading)
  }

  if (app === 'bbva') {
    const signal = /\b(compra|compraste|pago con tarjeta|pago realizado|pago aceptado con bizum|compra aceptada|compra realizada|operaci[oó]n de tarjeta)\b/i.test(combined)
    const match = body.match(/([\d.,]+)\s*(?:€|EUR)/i)
    if (signal && match) amount = parseLocalizedAmount(match[1])
    const merchantMatch = body.match(/\b(?:en|a)\s+(.+?)(?=\r?\n|saldo|\s+tarjeta|$)/i)
    merchant = cleanMerchant(merchantMatch?.[1] || (heading && !/^(bbva|notificación|compra|pago)$/i.test(heading) ? heading : ''))
    accountLabel = 'BBVA'
  }



  const categorySuggestion = merchant ? categoryForMerchant(merchant, categories) : null
  const merchantKey = merchantKeyFromName(merchant)

  if (!amount || !merchant || !merchantKey) {
    return {
      isPayment: false,
      sourceApp: app,
      reason: 'No se pudo extraer un importe y un comercio de forma segura.',
      amount,
      merchant,
    }
  }

  return {
    isPayment: true,
    sourceApp: app,
    amount,
    currencyCode: 'EUR',
    merchant,
    merchantKey,
    accountLabel,
    paymentChannel: app,
    occurredAt,
    categorySuggestion: categorySuggestion?.category || null,
    categoryConfidence: categorySuggestion?.confidence || null,
    categoryReason: categorySuggestion?.reason || null,
    status: 'needs_review',
  }
}

