// Merchant rules, merchant lookup and the notification inbox (task 7.5).
// One implementation shared by the Vercel API (api/gastos.js) and the Android WebView
// adapter (src/lib/supabase.js). It only uses the caller's authenticated Supabase client,
// so RLS by user_id is the access boundary on both platforms; no service keys are involved.
import {
  classifyKnownMerchant,
  merchantKeyFromName,
  normalizeOsmResult,
} from './merchant-classifier.js'
import { legacyMerchantKeyFromName } from './merchant-normalizer.js'
import {
  canPairPaymentNotifications,
  parsePaymentNotification,
} from './notification-parser.js'

export const MERCHANT_RESOURCES = Object.freeze([
  'merchant-lookup',
  'merchant-rules',
  'notification-captures',
])

const CACHE_DAYS = 30
const MAX_MERCHANT_NAME_LENGTH = 160
let lastNominatimRequestAt = 0

// ilike treats % and _ as wildcards: escape them so a name only matches itself.
function escapeLikePattern(value) {
  return String(value ?? '').replace(/[\\%_]/g, (character) => '\\' + character)
}

const reply = (status, body, headers) =>
  headers ? { status, body, headers } : { status, body }

function isMissingTable(error) {
  const code = String(error?.code || '')
  const message = String(error?.message || '').toLowerCase()
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    message.includes('could not find the table') ||
    (message.includes('relation') && message.includes('does not exist'))
  )
}

async function sha256Hex(value) {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  )
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function cleanMerchantSearchTerm(value) {
  return String(value || '')
    .normalize('NFKC')
    .trim()
    .replace(
      /\b(?:COMPRA|TARJETA|PAGO|PAGADO|PAYMENT|CONTACTLESS|TPV|POS|REVOLUT|GOOGLE\s+WALLET)\b/gi,
      ' ',
    )
    .replace(/\b\d{2,}\b/g, ' ')
    .replace(/[\s-]+/g, ' ')
    .trim()
    .slice(0, 100)
}

async function getExpenseCategories(supabase, userId) {
  const { data, error } = await supabase
    .from('categories')
    .select('name')
    .eq('user_id', userId)
    .eq('is_active', true)
    .in('direction', ['expense', 'both'])
    .order('name', { ascending: true })
  if (error) throw error
  return [
    ...new Set(
      (data || []).map((row) => String(row.name || '').trim()).filter(Boolean),
    ),
  ]
}

async function waitForNominatimSlot() {
  const delay = 1100 - (Date.now() - lastNominatimRequestAt)
  if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay))
  lastNominatimRequestAt = Date.now()
}

async function searchOpenStreetMap(query, fetchImpl) {
  await waitForNominatimSlot()
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.search = new URLSearchParams({
    q: `${query}, España`,
    format: 'jsonv2',
    addressdetails: '1',
    extratags: '1',
    namedetails: '1',
    limit: '5',
    countrycodes: 'es',
  }).toString()

  const response = await fetchImpl(url, {
    headers: {
      'User-Agent':
        'Finanzas-ui/1.0 (merchant category lookup; https://finanzas-ui-seven.vercel.app)',
      Accept: 'application/json',
      'Accept-Language': 'es-ES,es;q=0.9',
    },
    signal: AbortSignal.timeout(7000),
  })

  if (!response.ok) {
    const error = new Error(
      response.status === 429
        ? 'OpenStreetMap ha limitado temporalmente las búsquedas. Prueba más tarde.'
        : 'No se pudo consultar OpenStreetMap en este momento.',
    )
    error.statusCode = response.status === 429 ? 429 : 502
    throw error
  }

  const data = await response.json()
  return Array.isArray(data) ? data : []
}

async function readMerchantRule(supabase, userId, merchantKey, legacyKey) {
  const keys = [...new Set([merchantKey, legacyKey].filter(Boolean))]
  const { data: rows, error } = await supabase
    .from('merchant_category_rules')
    .select(
      'id, merchant_name, merchant_key, confidence, source, categories(name)',
    )
    .eq('user_id', userId)
    .in('merchant_key', keys)

  if (error) {
    if (isMissingTable(error)) return { available: false, rule: null }
    throw error
  }
  // The current key wins; a rule saved with the pre-1.0.59 key is the fallback.
  const data =
    (rows || []).find((row) => row.merchant_key === merchantKey) ||
    (rows || [])[0] ||
    null

  return {
    available: true,
    rule: data
      ? {
          id: data.id,
          merchantName: data.merchant_name,
          merchantKey: data.merchant_key,
          category: data.categories?.name || '',
          confidence: Number(data.confidence || 1),
          source: data.source,
        }
      : null,
  }
}

async function readLookupCache(supabase, userId, merchantKey) {
  const { data, error } = await supabase
    .from('merchant_lookup_cache')
    .select('results, expires_at')
    .eq('user_id', userId)
    .eq('merchant_key', merchantKey)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()

  if (error) {
    if (isMissingTable(error)) return { available: false, results: null }
    throw error
  }

  return {
    available: true,
    results: Array.isArray(data?.results) ? data.results : null,
  }
}

async function saveLookupCache(
  supabase,
  userId,
  merchantKey,
  queryName,
  results,
) {
  const { error } = await supabase.from('merchant_lookup_cache').upsert(
    {
      user_id: userId,
      merchant_key: merchantKey,
      query_name: queryName,
      results,
      provider: 'openstreetmap-nominatim',
      cached_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + CACHE_DAYS * 86400000).toISOString(),
    },
    { onConflict: 'user_id,merchant_key' },
  )

  if (error && !isMissingTable(error)) throw error
  return !error
}

async function lookupMerchant({ method, body, supabase, userId, fetchImpl }) {
  if (method !== 'POST') {
    return reply(
      405,
      { error: 'Utiliza POST para buscar un establecimiento.' },
      { Allow: 'POST' },
    )
  }

  const merchantName = String(body?.merchant || '').trim()
  const queryName = cleanMerchantSearchTerm(merchantName)
  const legacyKey = legacyMerchantKeyFromName(merchantName)
  const merchantKey = merchantKeyFromName(merchantName) || legacyKey
  if (merchantName.length < 2 || !queryName || !merchantKey) {
    return reply(400, { error: 'Escribe el nombre del establecimiento.' })
  }
  if (merchantName.length > MAX_MERCHANT_NAME_LENGTH) {
    return reply(400, {
      error:
        'El nombre del establecimiento es demasiado largo (máximo ' +
        MAX_MERCHANT_NAME_LENGTH +
        ' caracteres).',
    })
  }

  const categories = await getExpenseCategories(supabase, userId)
  const ruleState = await readMerchantRule(
    supabase,
    userId,
    merchantKey,
    legacyKey,
  )
  if (ruleState.rule) {
    return reply(200, {
      merchantName,
      source: 'saved-rule',
      suggestion: {
        category: ruleState.rule.category,
        confidence: 1,
        requiresConfirmation: false,
        reason:
          'Este comercio ya tiene una categoría que confirmaste anteriormente.',
      },
      results: [],
      cached: true,
      storageAvailable: true,
    })
  }

  const cacheState = await readLookupCache(supabase, userId, merchantKey)
  let results = cacheState.results
  const cached = Boolean(results)
  let lookupWarning = ''

  if (!results) {
    // Every lookup that reaches OpenStreetMap counts against the user's own allowance, so
    // nobody can spend the shared Nominatim quota of the app.
    const { data: lookupAllowed, error: lookupLimitError } = await supabase.rpc(
      'consume_user_rate_limit',
      { p_scope: 'merchant-lookup' },
    )
    if (lookupLimitError) throw lookupLimitError
    if (lookupAllowed !== true) {
      return reply(429, {
        error:
          'Has hecho muchas búsquedas de comercios seguidas. Espera un poco e inténtalo de nuevo.',
      })
    }
    try {
      const osmResults = await searchOpenStreetMap(queryName, fetchImpl)
      results = osmResults.map((item) => normalizeOsmResult(item, categories))
      await saveLookupCache(supabase, userId, merchantKey, queryName, results)
    } catch (error) {
      if (error?.statusCode) throw error
      lookupWarning =
        'La búsqueda web no está disponible ahora. Se ha intentado una clasificación local como alternativa.'
      results = []
    }
  }

  let suggestion =
    results.find((item) => item.category && item.category !== 'Otros') ||
    results[0] ||
    null

  if (
    (!suggestion || suggestion.category === 'Otros') &&
    results.length === 0
  ) {
    const known = classifyKnownMerchant(queryName, categories)
    if (known) {
      suggestion = {
        name: queryName,
        displayName: queryName,
        category: known.category,
        confidence: known.confidence,
        requiresConfirmation: known.requiresConfirmation,
        reason: known.reason,
        matchedBy: known.matchedBy,
        osmType: null,
        osmId: null,
        tags: {},
      }
    }
  }

  return reply(200, {
    merchantName,
    source:
      suggestion?.matchedBy === 'known-merchant'
        ? 'known-merchant'
        : 'openstreetmap',
    suggestion,
    results: results.slice(0, 5),
    cached,
    attribution: '© OpenStreetMap contributors',
    attributionUrl: 'https://www.openstreetmap.org/copyright',
    lookupWarning,
    storageAvailable: ruleState.available && cacheState.available,
    categoryOptions: categories,
  })
}

function mapRule(row, fallbackCategory = '') {
  return {
    id: row.id,
    merchantName: row.merchant_name,
    merchantKey: row.merchant_key,
    category: row.categories?.name || fallbackCategory,
    confidence: Number(row.confidence || 1),
    source: row.source,
    createdAt: row.created_at,
  }
}

async function merchantRules({ method, body, supabase, userId }) {
  if (method === 'GET') {
    const { data, error } = await supabase
      .from('merchant_category_rules')
      .select(
        'id, merchant_name, merchant_key, confidence, source, created_at, categories(name)',
      )
      .eq('user_id', userId)
      .order('merchant_name', { ascending: true })

    if (error) {
      if (isMissingTable(error))
        return reply(200, { available: false, rules: [] })
      throw error
    }
    return reply(200, {
      available: true,
      rules: (data || []).map((row) => mapRule(row)),
    })
  }

  if (method === 'POST') {
    const merchantName = String(body?.merchantName || '').trim()
    const categoryName = String(body?.category || '').trim()
    const legacyKey = legacyMerchantKeyFromName(merchantName)
    const merchantKey = merchantKeyFromName(merchantName) || legacyKey

    if (merchantName.length < 2 || merchantName.length > 160 || !merchantKey) {
      return reply(400, {
        error: 'El nombre del establecimiento no es válido.',
      })
    }
    if (!categoryName) return reply(400, { error: 'Selecciona una categoría.' })

    const { data: category, error: categoryError } = await supabase
      .from('categories')
      .select('id, name')
      .eq('user_id', userId)
      .eq('is_active', true)
      .in('direction', ['expense', 'both'])
      .ilike('name', escapeLikePattern(categoryName))
      .maybeSingle()

    if (categoryError) throw categoryError
    if (!category)
      return reply(400, {
        error: 'La categoría elegida no existe en tu lista.',
      })

    const { data, error } = await supabase
      .from('merchant_category_rules')
      .upsert(
        {
          user_id: userId,
          merchant_key: merchantKey,
          merchant_name: merchantName,
          category_id: category.id,
          source: 'user',
          confidence: 1,
        },
        { onConflict: 'user_id,merchant_key' },
      )
      .select(
        'id, merchant_name, merchant_key, confidence, source, created_at, categories(name)',
      )
      .single()

    if (error) {
      if (isMissingTable(error)) {
        return reply(503, {
          available: false,
          error:
            'La tabla de reglas estará disponible al activar la migración de Preview.',
        })
      }
      throw error
    }
    // Saving again replaces a copy kept under the pre-1.0.59 key instead of duplicating it.
    if (legacyKey && legacyKey !== merchantKey) {
      const { error: legacyError } = await supabase
        .from('merchant_category_rules')
        .delete()
        .eq('user_id', userId)
        .eq('merchant_key', legacyKey)
      if (legacyError) throw legacyError
    }
    return reply(200, { available: true, rule: mapRule(data, category.name) })
  }

  if (method === 'DELETE') {
    const id = String(body?.id || '')
    if (!id) return reply(400, { error: 'Falta el identificador de la regla.' })
    const { error } = await supabase
      .from('merchant_category_rules')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
    if (error) {
      if (isMissingTable(error)) {
        return reply(503, {
          available: false,
          error: 'La tabla de reglas todavía no está activada.',
        })
      }
      throw error
    }
    return reply(200, { available: true, success: true })
  }

  return reply(
    405,
    { error: 'Método no permitido.' },
    { Allow: 'GET, POST, DELETE' },
  )
}

async function notificationCaptures({ method, body, supabase, userId }) {
  if (method === 'GET') {
    const { data, error } = await supabase
      .from('notification_capture_events')
      .select(
        'id, source_app, notification_title, notification_text, occurred_at, status, created_at, parsed_merchant, parsed_amount, currency_code, account_label, payment_channel, pair_key, categories(name)',
      )
      .eq('user_id', userId)
      .order('occurred_at', { ascending: false })
      .limit(20)

    if (error) {
      if (isMissingTable(error))
        return reply(200, { available: false, events: [] })
      throw error
    }

    return reply(200, {
      available: true,
      events: (data || []).map((row) => ({
        id: row.id,
        sourceApp: row.source_app,
        title: row.notification_title,
        text: row.notification_text,
        occurredAt: row.occurred_at,
        status: row.status,
        merchant: row.parsed_merchant || '',
        amount: row.parsed_amount == null ? null : Number(row.parsed_amount),
        currencyCode: row.currency_code || 'EUR',
        account: row.account_label || '',
        paymentChannel: row.payment_channel || '',
        category: row.categories?.name || '',
        pairKey: row.pair_key || null,
      })),
    })
  }

  if (method === 'POST') {
    const sourceApp = String(body?.sourceApp || '')
      .trim()
      .toLowerCase()
    const packageName = String(body?.packageName || '').trim()
    const title = String(body?.title || '')
      .trim()
      .slice(0, 500)
    const text = String(body?.text || '')
      .trim()
      .slice(0, 2000)
    const occurredDate = new Date(body?.occurredAt || '')

    if (!['revolut', 'bbva', 'google_wallet'].includes(sourceApp)) {
      return reply(400, {
        error:
          'Solo se admiten notificaciones de Revolut, BBVA y Google Wallet.',
      })
    }
    if (
      packageName.length < 3 ||
      packageName.length > 180 ||
      !title ||
      !text ||
      !Number.isFinite(occurredDate.getTime())
    ) {
      return reply(400, {
        error: 'La notificación no contiene los datos mínimos necesarios.',
      })
    }
    const occurredAt = occurredDate.toISOString()

    const categories = await getExpenseCategories(supabase, userId)
    const parsed = parsePaymentNotification(
      { sourceApp, title, text, occurredAt },
      categories,
    )
    let categoryId = null

    if (parsed.categorySuggestion) {
      const { data: category, error: categoryError } = await supabase
        .from('categories')
        .select('id')
        .eq('user_id', userId)
        .eq('is_active', true)
        .in('direction', ['expense', 'both'])
        .ilike('name', escapeLikePattern(parsed.categorySuggestion))
        .maybeSingle()
      if (categoryError) throw categoryError
      categoryId = category?.id || null
    }

    const fingerprint = await sha256Hex(
      [sourceApp, packageName, title, text, occurredAt].join('|'),
    )

    const { data, error } = await supabase
      .from('notification_capture_events')
      .insert({
        user_id: userId,
        source_app: sourceApp,
        package_name: packageName,
        fingerprint,
        notification_title: parsed.isPayment ? parsed.merchant : sourceApp,
        notification_text: parsed.isPayment
          ? `Pago detectado: ${parsed.amount.toFixed(2)} ${parsed.currencyCode}`
          : `Aviso recibido de ${sourceApp}`,
        occurred_at: occurredAt,
        status: parsed.isPayment ? 'needs_review' : 'received',
        parsed_merchant: parsed.isPayment ? parsed.merchant : null,
        parsed_amount: parsed.isPayment ? parsed.amount : null,
        currency_code: parsed.isPayment ? parsed.currencyCode : 'EUR',
        category_id: categoryId,
        account_label: parsed.isPayment ? parsed.accountLabel : null,
        payment_channel: parsed.isPayment ? parsed.paymentChannel : null,
      })
      .select(
        'id, source_app, parsed_merchant, parsed_amount, currency_code, occurred_at, status, account_label, payment_channel',
      )
      .single()

    if (error) {
      if (isMissingTable(error)) {
        return reply(503, {
          available: false,
          error:
            'El buzón de notificaciones estará disponible al activar la migración de Preview.',
        })
      }
      if (error.code === '23505')
        return reply(200, { available: true, duplicate: true })
      throw error
    }

    let event = data
    let paired = false

    if (parsed.isPayment) {
      const windowMs = 3 * 60 * 1000
      const { data: candidates, error: candidateError } = await supabase
        .from('notification_capture_events')
        .select(
          'id, source_app, parsed_merchant, parsed_amount, currency_code, occurred_at, status',
        )
        .eq('user_id', userId)
        .neq('id', data.id)
        .neq('source_app', sourceApp)
        .eq('parsed_amount', parsed.amount)
        .eq('currency_code', parsed.currencyCode)
        .eq('status', 'needs_review')
        .gte(
          'occurred_at',
          new Date(occurredDate.getTime() - windowMs).toISOString(),
        )
        .lte(
          'occurred_at',
          new Date(occurredDate.getTime() + windowMs).toISOString(),
        )
        .order('occurred_at', { ascending: false })
        .limit(30)

      if (candidateError) throw candidateError

      const match = (candidates || []).find((candidate) =>
        canPairPaymentNotifications(
          {
            source_app: data.source_app,
            parsed_merchant: data.parsed_merchant,
            parsed_amount: data.parsed_amount,
            currency_code: data.currency_code,
            occurred_at: data.occurred_at,
          },
          candidate,
          windowMs,
        ),
      )

      if (match) {
        const pairKey = await sha256Hex(
          [userId, ...[data.id, match.id].sort()].join('|'),
        )

        const { error: pairError } = await supabase
          .from('notification_capture_events')
          .update({ status: 'paired', pair_key: pairKey })
          .eq('user_id', userId)
          .in('id', [data.id, match.id])

        if (pairError) throw pairError
        event = { ...data, status: 'paired' }
        paired = true
      }
    }

    return reply(201, {
      available: true,
      duplicate: false,
      paired,
      ledgerPosted: false,
      event: {
        id: event.id,
        status: event.status,
        merchant: event.parsed_merchant || '',
        amount:
          event.parsed_amount == null ? null : Number(event.parsed_amount),
        currencyCode: event.currency_code || 'EUR',
        account: event.account_label || '',
        paymentChannel: event.payment_channel || '',
        categorySuggestion: parsed.categorySuggestion || null,
      },
      message: paired
        ? 'Las notificaciones de Revolut y Google Wallet se han unido como una sola compra pendiente de revisión. No se ha creado ningún gasto.'
        : parsed.isPayment
          ? 'Notificación de pago reconocida. Está pendiente de revisión y no ha modificado tus saldos.'
          : 'Notificación recibida, pero no se ha podido reconocer un pago con seguridad.',
    })
  }

  return reply(405, { error: 'Método no permitido.' }, { Allow: 'GET, POST' })
}

/**
 * Returns `{ status, body, headers? }` for a merchant resource, or `null` when `resource`
 * is not a merchant resource. Errors with `statusCode` (OpenStreetMap limits) propagate.
 */
export async function handleMerchantResourceRequest({
  resource,
  method,
  body = {},
  supabase,
  userId,
  fetchImpl = globalThis.fetch,
}) {
  const normalizedMethod = String(method || 'GET').toUpperCase()
  const context = {
    method: normalizedMethod,
    body: body || {},
    supabase,
    userId,
    fetchImpl,
  }
  if (resource === 'merchant-lookup') return lookupMerchant(context)
  if (resource === 'merchant-rules') return merchantRules(context)
  if (resource === 'notification-captures') return notificationCaptures(context)
  return null
}
