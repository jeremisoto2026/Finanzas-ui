import { createClient } from "npm:@supabase/supabase-js@2.119.0"
import { corsHeaders as sharedCorsHeaders, handleCors } from "../_shared/cors.ts"
import { hasAiProcessingConsent } from "../_shared/ai-consent.js"
import { redactNotificationText } from "../_shared/redact-notification.js"
import { resolveAmount } from "./amount-resolution.js"
import { normalizeMerchantKey } from "./normalize-merchant-key.js"
import { createAiBudget, runBoundedAiBatch, shouldRequestMerchantSuggestion, uniqueMerchantSuggestionJobs } from "./ai-batch.js"
import { classifyExpenseMerchant, classifyIncomeNotice, classifyExplicitBankNotificationDirection } from "./finance-intelligence.js"
import { classifyUnknownMerchantWithCloudflare, classifyBankNotificationWithCloudflare } from "./finance-ai.js"

const KNOWN_SOURCES: Record<string, { packageName: string; label: string; isWallet: boolean }> = {
  revolut: {
    packageName: "com.revolut.revolut",
    label: "Revolut",
    isWallet: false,
  },
  bbva: {
    packageName: "com.bbva.bbvacontigo",
    label: "BBVA",
    isWallet: false,
  },
  google_wallet: {
    packageName: "com.google.android.apps.walletnfcrel",
    label: "Google Wallet",
    isWallet: true,
  },
}

const LEGACY_SOURCE_KEYS: Record<string, string> = {
  REVOLUT: "revolut",
  BBVA: "bbva",
  GOOGLE_WALLET: "google_wallet",
  "google wallet": "google_wallet",
  "Google Wallet": "google_wallet",
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const PACKAGE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/

function corsHeaders(origin: string) {
  return sharedCorsHeaders(origin, "POST, OPTIONS")
}

function json(data: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("es")
}

type AccountRow = {
  id: string
  name: string
  institution?: string | null
  currency_code: string
  is_active: boolean
  account_type?: string
}

type AccountSourceMapping = {
  account_id: string
  source_app: string
  is_active: boolean
}

type CaptureSource = {
  sourceApp: string
  packageName: string
  label: string
  isWallet: boolean
}

type ValidCapture = {
  id: string
  merchant: string
  amountCents: number
  currencyCode: "EUR"
  occurredAt: string
  accountLabel: string | null
  categorySuggestion: string | null
  sources: CaptureSource[]
  isPaired: boolean
  notificationText: string
}

/**
 * A bank-only notice is routed through its own app-to-account mapping.
 * Wallet-only is automatically routed only when the user has exactly one
 * active bank source linked. Multiple linked banks require manual review.
 */
function isEligibleBankAccount(account: AccountRow, currencyCode: string) {
  const accountType = String(account.account_type || "bank").toLowerCase()
  return account.is_active === true &&
    String(account.currency_code || "EUR").trim().toUpperCase() === currencyCode &&
    ["bank", "debit_card", "credit_card", "digital_wallet", "savings"].includes(accountType)
}

function resolveMappedAccount(
  capture: ValidCapture,
  mappings: AccountSourceMapping[],
  accounts: AccountRow[],
) {
  const bankSources = capture.sources.filter((source) => !source.isWallet)
  const activeMappings = mappings.filter((mapping) => mapping.is_active)

  if (bankSources.length === 1) {
    const bankSource = bankSources[0]
    const savedMapping = mappings.find((mapping) => mapping.source_app === bankSource.sourceApp)

    // Respect an explicit opt-out. An inactive mapping must never be silently re-enabled.
    if (savedMapping && !savedMapping.is_active) return null

    if (savedMapping?.is_active) {
      return accounts.find((item) =>
        item.id === savedMapping.account_id && isEligibleBankAccount(item, capture.currencyCode)
      ) || null
    }

    // First resolve an exact account-name or institution match. This lets a
    // user with several accounts route CaixaBank/Santander/etc. by their own
    // account metadata without a hardcoded list of bank brands.
    const eligibleAccounts = accounts.filter((item) =>
      isEligibleBankAccount(item, capture.currencyCode)
    )
    const sourceLabel = normalizeText(bankSource.label)
    const exactMatches = eligibleAccounts.filter((item) =>
      normalizeText(item.name) === sourceLabel ||
      normalizeText(String(item.institution || "")) === sourceLabel
    )
    if (exactMatches.length === 1) return exactMatches[0]
    if (exactMatches.length > 1) return null

    // A sole eligible account is also an unambiguous first-use destination.
    return eligibleAccounts.length === 1 ? eligibleAccounts[0] : null
  }

  if (bankSources.length > 1) return null

  // Wallet-only notices can use an existing bank link only when exactly one is active.
  if (activeMappings.length !== 1) return null
  return accounts.find((item) =>
    item.id === activeMappings[0].account_id &&
    isEligibleBankAccount(item, capture.currencyCode)
  ) || null
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  )
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

function normalizeCaptureSource(value: unknown): CaptureSource {
  if (typeof value === "string") {
    const legacyKey = LEGACY_SOURCE_KEYS[value] ||
      LEGACY_SOURCE_KEYS[value.trim()] ||
      value.trim().toLocaleLowerCase("es")
    const known = KNOWN_SOURCES[legacyKey]
    if (!known) {
      throw new Error("La aplicación de origen de una captura no es válida.")
    }
    return {
      sourceApp: legacyKey,
      packageName: known.packageName,
      label: known.label,
      isWallet: known.isWallet,
    }
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Una aplicación de origen tiene un formato incorrecto.")
  }

  const item = value as Record<string, unknown>
  const requestedKey = String(item.sourceApp || item.appId || "").trim()
  const known = KNOWN_SOURCES[requestedKey]
  if (known) {
    return {
      sourceApp: requestedKey,
      packageName: known.packageName,
      label: known.label,
      isWallet: known.isWallet,
    }
  }

  if (!requestedKey.startsWith("android:")) {
    throw new Error("La clave de una aplicación bancaria no es válida.")
  }

  const packageName = String(item.packageName || "").trim()
  const expectedKey = "android:" + packageName
  if (
    !PACKAGE_PATTERN.test(packageName) ||
    requestedKey !== expectedKey ||
    packageName.length > 180
  ) {
    throw new Error("El paquete de la aplicación bancaria no es válido.")
  }

  const label = String(item.label || packageName.substring(packageName.lastIndexOf(".") + 1))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100)
  if (label.length < 2) {
    throw new Error("El nombre de la aplicación de origen no es válido.")
  }

  return {
    sourceApp: requestedKey,
    packageName,
    label,
    isWallet: false,
  }
}



type ValidIncomeCandidate = {
  id: string
  sourceApp: string
  packageName: string
  sourceLabel: string
  amountCents: number | null
  occurredAt: string
  reason: string
  suggestedCategory: string | null
  classificationConfidence: number
  notificationText: string
}

function validateIncomeCandidate(value: unknown, redactPersonNames = true): ValidIncomeCandidate {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Un posible ingreso tiene un formato incorrecto.")
  }
  const item = value as Record<string, unknown>
  const id = String(item.id || "")
  if (!UUID_PATTERN.test(id)) throw new Error("Un posible ingreso no tiene un identificador válido.")

  const sourceApp = String(item.sourceApp || "").trim()
  const packageName = String(item.packageName || "").trim()
  const sourceLabel = String(item.sourceLabel || "").trim().replace(/\\s+/g, " ").slice(0, 100)
  const known = KNOWN_SOURCES[sourceApp]
  const validKnown = Boolean(known && !known.isWallet && known.packageName === packageName)
  const validDynamic = sourceApp === "android:" + packageName && PACKAGE_PATTERN.test(packageName)
  if ((!validKnown && !validDynamic) || sourceLabel.length < 2) {
    throw new Error("La aplicación de origen del posible ingreso no es válida.")
  }

  const rawAmount = item.amountCents
  const amountCents = rawAmount === null || rawAmount === undefined ? null : Number(rawAmount)
  if (amountCents !== null &&
    (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 100_000_000)) {
    throw new Error("El importe del posible ingreso no es válido.")
  }
  if (String(item.currencyCode || "EUR").trim().toUpperCase() !== "EUR") {
    throw new Error("Por ahora solo se admiten posibles ingresos en EUR.")
  }
  const occurredAtMillis = Number(item.occurredAtMillis)
  if (!Number.isFinite(occurredAtMillis) || occurredAtMillis < 1_500_000_000_000 ||
    occurredAtMillis > Date.now() + 10 * 60 * 1000) {
    throw new Error("La fecha del posible ingreso no es válida.")
  }
  const reason = String(item.reason || "").trim().slice(0, 240)
  if (reason.length < 2) throw new Error("Falta el motivo de revisión del posible ingreso.")
  const suggestedCategory = String(item.suggestedCategory || "").trim().slice(0, 80) || null
  const classificationConfidence = Number(item.classificationConfidence || 0)
  if (!Number.isFinite(classificationConfidence) || classificationConfidence < 0 || classificationConfidence > 1) {
    throw new Error("La confianza de clasificación del ingreso no es válida.")
  }

  return {
    id,
    sourceApp,
    packageName,
    sourceLabel,
    amountCents,
    occurredAt: new Date(occurredAtMillis).toISOString(),
    reason,
    suggestedCategory,
    classificationConfidence,
    notificationText: redactNotificationText(String(item.notificationText || "").trim().slice(0, 4_000), { redactPeople: redactPersonNames }),
  }
}

function validateCapture(value: unknown, redactPersonNames = true): ValidCapture {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Una captura tiene un formato incorrecto.")
  }

  const item = value as Record<string, unknown>
  const id = String(item.id || "")
  if (!UUID_PATTERN.test(id)) {
    throw new Error("Una captura no tiene un identificador válido.")
  }

  const merchant = String(item.merchant || "").trim().slice(0, 160)
  if (merchant.length < 2) {
    throw new Error("Una captura no contiene un comercio válido.")
  }

  const amountCents = Number(item.amountCents)
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 100_000_000) {
    throw new Error("Una captura no contiene un importe válido.")
  }

  const currencyCode = String(item.currencyCode || "EUR").trim().toUpperCase()
  if (currencyCode !== "EUR") {
    throw new Error("Por ahora solo se admiten pagos en EUR.")
  }

  const occurredAtMillis = Number(item.occurredAtMillis)
  if (!Number.isFinite(occurredAtMillis) || occurredAtMillis < 1_500_000_000_000 ||
    occurredAtMillis > Date.now() + 10 * 60 * 1000) {
    throw new Error("Una captura contiene una fecha no válida.")
  }

  const rawSources = Array.isArray(item.sources) ? [...item.sources] : []
  // Older Android queues can contain a capture whose source array was stripped
  // when Google Wallet was removed. Recover only the two explicitly supported
  // bank labels; never infer or restore Google Wallet as a source.
  if (rawSources.length === 0) {
    const legacyAccountLabel = String(item.accountName || item.accountLabel || "").trim()
    const normalizedLegacyLabel = legacyAccountLabel.toLocaleLowerCase("es")
    const legacySourceKey = LEGACY_SOURCE_KEYS[legacyAccountLabel] ||
      LEGACY_SOURCE_KEYS[normalizedLegacyLabel] ||
      (KNOWN_SOURCES[normalizedLegacyLabel] ? normalizedLegacyLabel : "")
    if (legacySourceKey && KNOWN_SOURCES[legacySourceKey] && !KNOWN_SOURCES[legacySourceKey].isWallet) {
      rawSources.push(legacySourceKey)
    }
  }
  if (rawSources.length < 1 || rawSources.length > 2) {
    throw new Error("Una captura debe proceder de una app bancaria autorizada.")
  }

  const sourceMap = new Map<string, CaptureSource>()
  for (const rawSource of rawSources) {
    const source = normalizeCaptureSource(rawSource)
    sourceMap.set(source.sourceApp, source)
  }
  const sources = [...sourceMap.values()]
  if (sources.length < 1 || sources.length > 2) {
    throw new Error("Una captura contiene demasiadas aplicaciones de origen.")
  }

  const walletSources = sources.filter((source) => source.isWallet)
  const bankSources = sources.filter((source) => !source.isWallet)
  // Enforce bank-only capture server-side as well as in Android. Reject legacy
  // clients and forged payloads containing Google Wallet before any DB writes.
  if (walletSources.length > 0) {
    throw new Error("Google Wallet no está autorizada como fuente de capturas.")
  }
  if (bankSources.length !== sources.length || bankSources.length > 1) {
    throw new Error("Una captura debe proceder de una única aplicación bancaria autorizada.")
  }

  const rawCategory = String(item.categorySuggestion || "").trim()
  const categorySuggestion = rawCategory.length >= 2
    ? rawCategory.slice(0, 120)
    : null

  const accountLabel = bankSources[0]?.label ||
    String(item.accountName || item.accountLabel || "").trim().slice(0, 100) ||
    null

  return {
    id,
    merchant,
    amountCents,
    currencyCode: "EUR",
    occurredAt: new Date(occurredAtMillis).toISOString(),
    accountLabel,
    categorySuggestion,
    sources,
    isPaired: sources.length > 1 && item.isPaired === true,
    notificationText: redactNotificationText(String(item.notificationText || "").trim().slice(0, 4_000), { redactPeople: redactPersonNames }),
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || ""

  const corsResponse = handleCors(req, "POST, OPTIONS")
  if (corsResponse) return corsResponse

  if (req.method !== "POST") {
    return json({ error: "Método no permitido." }, 405, origin)
  }

  try {
    const authorization = req.headers.get("Authorization") || ""
    const token = authorization.replace(/^Bearer\s+/i, "").trim()
    if (!token) {
      return json({ error: "Debes iniciar sesión para sincronizar capturas." }, 401, origin)
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")
    const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ||
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY")

    if (!supabaseUrl || !publishableKey) {
      throw new Error("Falta la configuración del cliente Supabase.")
    }

    // User JWT is forwarded to PostgREST; every query remains protected by RLS.
    // The function does not use the service-role key.
    const supabase = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    })

    const { data: authData, error: authError } = await supabase.auth.getUser(token)
    if (authError || !authData?.user) {
      return json({ error: "La sesión no es válida o ha caducado." }, 401, origin)
    }

    // Consent lookup errors must never enable external AI; deterministic processing can continue.
    const { data: aiProfile, error: aiConsentError } = await supabase
      .from("profiles")
      .select("ai_processing_consent")
      .eq("id", authData.user.id)
      .maybeSingle()
    const aiProcessingConsent = !aiConsentError && hasAiProcessingConsent(aiProfile)
    if (aiConsentError) {
      console.warn("No se pudo verificar el consentimiento de IA; se omite el proveedor externo.")
    }

    const { data: rateAllowed, error: rateError } = await supabase.rpc("consume_user_rate_limit", {
      p_scope: "notification-sync",
    })
    if (rateError) throw rateError
    if (!rateAllowed) {
      return json({ error: "Has alcanzado el límite de sincronización. Inténtalo más tarde." }, 429, origin)
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return json({ error: "El contenido de sincronización no es válido." }, 400, origin)
    }
    const redactPersonNames = body.redactPersonNames !== false
    const rawCaptures = Array.isArray(body.captures) ? body.captures : []
    const rawIncomeCandidates = Array.isArray(body.incomeCandidates) ? body.incomeCandidates : []
    if (rawCaptures.length > 100 || rawIncomeCandidates.length > 100) {
      return json({ error: "Se pueden sincronizar como máximo 100 elementos de cada tipo por envío." }, 413, origin)
    }
    if (rawCaptures.length === 0 && rawIncomeCandidates.length === 0) {
      return json({ ok: true, syncedCaptures: 0, syncedEvents: 0, syncedIncomeCandidates: 0 }, 200, origin)
    }

    // Validate captures independently. One stale/legacy local item (for example,
    // a Wallet capture left on-device after Wallet was disabled) must not reject
    // every valid BBVA/Revolut movement in the same synchronization batch.
    const captures: ValidCapture[] = []
    let rejectedCaptures = 0
    for (const rawCapture of rawCaptures) {
      try {
        captures.push(validateCapture(rawCapture, redactPersonNames))
      } catch (captureError) {
        rejectedCaptures++
        console.warn(
          "Se omitió una captura local no válida; el resto del lote seguirá sincronizándose.",
          captureError instanceof Error ? captureError.message : "Error de validación",
        )
      }
    }
    const incomeCandidates = rawIncomeCandidates.map((candidate) => validateIncomeCandidate(candidate, redactPersonNames))
    const userId = authData.user.id

    const { data: categories, error: categoryError } = await supabase
      .from("categories")
      .select("id, name")
      .eq("user_id", userId)
      .eq("is_active", true)
      .in("direction", ["expense", "both"])
    if (categoryError) throw categoryError

    const { data: incomeCategories, error: incomeCategoryError } = (incomeCandidates.length > 0 || captures.length > 0)
      ? await supabase
        .from("categories")
        .select("id, name")
        .eq("user_id", userId)
        .eq("is_active", true)
        .in("direction", ["income", "both"])
      : { data: [], error: null }
    if (incomeCategoryError) throw incomeCategoryError

    const { data: accounts, error: accountError } = await supabase
      .from("accounts")
      .select("id, name, institution, currency_code, is_active, account_type")
      .eq("user_id", userId)
    if (accountError) throw accountError

    const { data: accountMappings, error: mappingError } = await supabase
      .from("account_notification_sources")
      .select("account_id, source_app, is_active")
      .eq("user_id", userId)
    if (mappingError) throw mappingError

    const { data: merchantRules, error: ruleError } = await supabase
      .from("merchant_category_rules")
      .select("merchant_key, category_id, confidence, source")
      .eq("user_id", userId)
    if (ruleError) throw ruleError

    const categoryIds = new Map(
      (categories || []).map((category) => [normalizeText(category.name), category.id]),
    )
    const expenseCategoryIds = new Set((categories || []).map((category) => category.id))
    const rulesByKey = new Map((merchantRules || []).map((rule) => [
      String(rule.merchant_key || ""),
      rule,
    ]))

    const rows: Record<string, unknown>[] = []
    let autoPosted = 0
    let pendingReview = 0
    const aiIncomeRows: Record<string, unknown>[] = []
    const reclassifiedIncomeCaptures: ValidCapture[] = []
    const aiBudget = createAiBudget({ budgetMs: 12_000, maxCalls: 20 })
    let confirmedMerchantExamples: Array<{ merchant_key: string; final_category: string }> = []

    if (aiProcessingConsent) {
      const { data: confirmedRows, error: confirmedError } = await supabase
        .from("capture_decisions")
        .select("merchant_key, final_category")
        .eq("user_id", userId)
        .eq("user_confirmed", true)
        .eq("final_direction", "expense")
        .not("merchant_key", "is", null)
        .not("final_category", "is", null)
        .order("decided_at", { ascending: false })
        .limit(20)
      if (confirmedError) throw confirmedError
      confirmedMerchantExamples = (confirmedRows || []).map((item) => ({
        merchant_key: String(item.merchant_key || "").slice(0, 120),
        final_category: String(item.final_category || "").slice(0, 80),
      })).filter((item) => item.merchant_key && item.final_category)
    }

    const analysisJobs = [
      ...captures.map((capture) => ({
        key: "capture:" + capture.id,
        notificationText: capture.notificationText,
      })),
      ...incomeCandidates.map((candidate) => ({
        key: "income:" + candidate.id,
        notificationText: candidate.notificationText,
      })),
    ].filter((item) => aiProcessingConsent && item.notificationText.trim().length >= 3)

    const analysisResults = await runBoundedAiBatch(
      analysisJobs,
      async (item, { timeoutMs }) => {
        const startedAt = Date.now()
        const analysis = await classifyBankNotificationWithCloudflare({
          notificationText: item.notificationText,
          expenseCategories: categories || [],
          incomeCategories: incomeCategories || [],
          confirmedExamples: confirmedMerchantExamples,
          timeoutMs,
        })
        return {
          analysis,
          latencyMs: Date.now() - startedAt,
          failed: !analysis,
        }
      },
      { budget: aiBudget, concurrency: 3 },
    )
    const analysisMetadata = new Map(
      analysisJobs.map((item, index) => [item.key, analysisResults[index] || null]),
    )
    const notificationAnalyses = new Map(
      analysisJobs.map((item, index) => [item.key, analysisResults[index]?.analysis || null]),
    )

    // Decide which captures genuinely need a second, merchant-only suggestion.
    // A valid category from notification analysis always suppresses that second call.
    const merchantContexts = new Map()
    const merchantJobs = []
    for (const capture of captures) {
      const notificationAnalysis = notificationAnalyses.get("capture:" + capture.id) || null
      const explicitDirection = classifyExplicitBankNotificationDirection(capture.notificationText)
      const resolvedDirection = explicitDirection || notificationAnalysis?.direction || null
      const merchantKey = normalizeMerchantKey(notificationAnalysis?.description || capture.merchant)
      const savedRule = rulesByKey.get(merchantKey)
      const ruleCategoryId = savedRule &&
        Number(savedRule.confidence || 0) >= 0.9 &&
        expenseCategoryIds.has(savedRule.category_id)
        ? savedRule.category_id
        : null
      const suggestedCategoryId = capture.categorySuggestion
        ? categoryIds.get(normalizeText(capture.categorySuggestion)) || null
        : null
      const deterministic = classifyExpenseMerchant(capture.merchant, categories || [])
      const directionCategoryId = resolvedDirection === "expense" && notificationAnalysis?.category
        ? categoryIds.get(normalizeText(notificationAnalysis.category)) || null
        : null
      const needsMerchantSuggestion = shouldRequestMerchantSuggestion({
        hasConsent: aiProcessingConsent,
        direction: resolvedDirection,
        notificationCategoryId: directionCategoryId,
        savedRuleCategoryId: ruleCategoryId,
        deviceCategoryId: suggestedCategoryId,
        deterministicCategoryId: deterministic.category?.id || null,
        cachedSuggestionCategoryId: null,
      })

      merchantContexts.set(capture.id, {
        merchantKey,
        resolvedDirection,
        ruleCategoryId,
        suggestedCategoryId,
        deterministic,
        directionCategoryId,
        needsMerchantSuggestion,
      })
      if (needsMerchantSuggestion && merchantKey) {
        merchantJobs.push({
          captureId: capture.id,
          merchantKey,
          merchant: capture.merchant,
        })
      }
    }

    // One merchant-only request is enough for all identical merchants in this batch.
    const uniqueMerchantJobs = uniqueMerchantSuggestionJobs(merchantJobs)

    // Read only unconfirmed AI suggestions from this user's private cache.
    const cachedMerchantSuggestions = new Map()
    const uniqueMerchantKeys = uniqueMerchantJobs.map((item) => item.merchantKey)
    if (aiProcessingConsent && uniqueMerchantKeys.length > 0) {
      const { data: cachedRows, error: cacheReadError } = await supabase
        .from("merchant_ai_suggestions")
        .select("merchant_key, category_id, confidence")
        .eq("user_id", userId)
        .in("merchant_key", uniqueMerchantKeys)
        .gt("expires_at", new Date().toISOString())
      if (cacheReadError) throw cacheReadError
      for (const cached of cachedRows || []) {
        const confidence = Number(cached.confidence || 0)
        if (confidence >= 0.65 && confidence < 0.9 && expenseCategoryIds.has(cached.category_id)) {
          cachedMerchantSuggestions.set(cached.merchant_key, cached.category_id)
        }
      }
    }

    const merchantJobsToClassify = uniqueMerchantJobs.filter((job) => {
      const firstCaptureContext = merchantContexts.get(job.captureIds[0])
      return shouldRequestMerchantSuggestion({
        hasConsent: aiProcessingConsent,
        direction: firstCaptureContext?.resolvedDirection ?? null,
        notificationCategoryId: firstCaptureContext?.directionCategoryId,
        savedRuleCategoryId: firstCaptureContext?.ruleCategoryId,
        deviceCategoryId: firstCaptureContext?.suggestedCategoryId,
        deterministicCategoryId: firstCaptureContext?.deterministic?.category?.id || null,
        cachedSuggestionCategoryId: cachedMerchantSuggestions.get(job.merchantKey) || null,
      })
    })

    const merchantSuggestionResults = await runBoundedAiBatch(
      merchantJobsToClassify,
      (job, { timeoutMs }) => classifyUnknownMerchantWithCloudflare({
        merchant: job.merchant,
        categories: categories || [],
        timeoutMs,
      }),
      { budget: aiBudget, concurrency: 3 },
    )

    const merchantSuggestionByCapture = new Map()
    const newMerchantSuggestions = []
    for (const job of uniqueMerchantJobs) {
      const cachedCategoryId = cachedMerchantSuggestions.get(job.merchantKey)
      if (cachedCategoryId) {
        for (const captureId of job.captureIds) {
          merchantSuggestionByCapture.set(captureId, { categoryId: cachedCategoryId, cached: true })
        }
      }
    }
    merchantJobsToClassify.forEach((job, index) => {
      const suggestion = merchantSuggestionResults[index]
      const categoryId = suggestion ? categoryIds.get(normalizeText(suggestion.category)) || null : null
      if (!categoryId || Number(suggestion?.confidence || 0) >= 0.9) return
      for (const captureId of job.captureIds) {
        merchantSuggestionByCapture.set(captureId, { categoryId, cached: false })
      }
      newMerchantSuggestions.push({
        user_id: userId,
        merchant_key: job.merchantKey,
        merchant_name: String(job.merchant || job.merchantKey).trim().slice(0, 160),
        category_id: categoryId,
        confidence: Math.min(0.89, Math.max(0.65, Number(suggestion.confidence))),
        source: "cloudflare-workers-ai",
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      })
    })
    if (newMerchantSuggestions.length > 0) {
      const { error: cacheWriteError } = await supabase
        .from("merchant_ai_suggestions")
        .upsert(newMerchantSuggestions, { onConflict: "user_id,merchant_key" })
      if (cacheWriteError) throw cacheWriteError
    }

    const decisionRows: Record<string, unknown>[] = []
    for (const capture of captures) {
      const ai = notificationAnalyses.get("capture:" + capture.id) || null
      const meta = analysisMetadata.get("capture:" + capture.id)
      const context = merchantContexts.get(capture.id)
      const regexDirection = classifyExplicitBankNotificationDirection(capture.notificationText)
      const decisionOrigin = context?.ruleCategoryId
        ? "saved_rule"
        : regexDirection
          ? "explicit_regex"
          : context?.deterministic?.category?.id
            ? "deterministic_merchant"
            : ai
              ? "ai"
              : "none"
      decisionRows.push({
        user_id: userId,
        capture_fingerprint: await sha256(userId + "|" + capture.id),
        merchant_key: context?.resolvedDirection === "expense" ? context.merchantKey || null : null,
        decision_origin: decisionOrigin,
        direction_regex: regexDirection,
        direction_ai: ai?.direction || null,
        category_ai: ai?.category || null,
        ai_confidence: ai?.confidence ?? null,
        disagreed: Boolean(regexDirection && ai?.direction && ai.direction !== "unknown" && regexDirection !== ai.direction),
        ai_model: ai?.model || (meta?.failed ? (Deno.env.get("FINANCE_AI_MODEL") || "@cf/meta/llama-3.1-8b-instruct-fast") : null),
        ai_latency_ms: meta?.latencyMs ?? null,
        ai_failed: meta?.failed === true,
      })
    }
    for (const candidate of incomeCandidates) {
      const ai = notificationAnalyses.get("income:" + candidate.id) || null
      const meta = analysisMetadata.get("income:" + candidate.id)
      decisionRows.push({
        user_id: userId,
        capture_fingerprint: await sha256(userId + "|" + candidate.id),
        merchant_key: null,
        decision_origin: "device_classifier",
        direction_regex: "income",
        direction_ai: ai?.direction || null,
        category_ai: ai?.category || null,
        ai_confidence: ai?.confidence ?? null,
        disagreed: Boolean(ai?.direction && ai.direction !== "unknown" && ai.direction !== "income"),
        ai_model: ai?.model || (meta?.failed ? (Deno.env.get("FINANCE_AI_MODEL") || "@cf/meta/llama-3.1-8b-instruct-fast") : null),
        ai_latency_ms: meta?.latencyMs ?? null,
        ai_failed: meta?.failed === true,
      })
    }
    if (decisionRows.length > 0) {
      const { error: decisionError } = await supabase
        .from("capture_decisions")
        .upsert(decisionRows, {
          onConflict: "user_id,capture_fingerprint",
          ignoreDuplicates: true,
        })
      if (decisionError) throw decisionError
    }

    for (const capture of captures) {
      const pairKey = await sha256(userId + "|" + capture.id)
      const notificationAnalysis = notificationAnalyses.get("capture:" + capture.id) || null
      const captureAmount = resolveAmount({
        parserCents: capture.amountCents,
        aiAmount: notificationAnalysis?.amount,
      })
      const explicitDirection = classifyExplicitBankNotificationDirection(capture.notificationText)
      const resolvedDirection = explicitDirection || notificationAnalysis?.direction || null
      if (resolvedDirection === "income") {
        // If this capture was previously saved as a pending expense, remove that
        // stale card from the expense queue before exposing the income candidate.
        const { data: existingExpense, error: existingExpenseError } = await supabase
          .from("transactions")
          .select("id")
          .eq("user_id", userId)
          .in("idempotency_key", [pairKey, capture.id])
          .eq("kind", "expense")
          .eq("status", "posted")
          .maybeSingle()
        if (existingExpenseError) throw existingExpenseError

        if (!existingExpense?.id) {
          const source = capture.sources[0]
          const matchingIncomeCandidate = source && incomeCandidates.some((candidate) =>
            candidate.sourceApp === source.sourceApp &&
            candidate.amountCents !== null &&
            candidate.amountCents === capture.amountCents &&
            Math.abs(new Date(candidate.occurredAt).getTime() - new Date(capture.occurredAt).getTime()) <= 2_000
          )
          const localIncomeSuggestion = classifyIncomeNotice(capture.notificationText, incomeCategories || [])
          if (source && !matchingIncomeCandidate) {
            aiIncomeRows.push({
              user_id: userId,
              source_app: source.sourceApp,
              source_label: source.label,
              fingerprint: await sha256(userId + "|ai-income|" + capture.id),
              amount: captureAmount.amountCents === null ? null : captureAmount.amountCents / 100,
              amount_source: captureAmount.source,
              amount_mismatch: captureAmount.mismatch,
              currency_code: capture.currencyCode,
              occurred_at: capture.occurredAt,
              reason: notificationAnalysis?.description || "Entrada de dinero detectada; confirma el origen antes de registrarla",
              suggested_category: notificationAnalysis?.category || localIncomeSuggestion.categoryName,
              classification_confidence: notificationAnalysis?.confidence ?? 0.82,
              classification_source: explicitDirection === "income"
                ? "explicit-bank-direction"
                : "cloudflare-workers-ai-direction",
              status: "needs_review",
            })
            reclassifiedIncomeCaptures.push(capture)
          }
          const { error: staleExpenseError } = await supabase
            .from("notification_capture_events")
            .update({ status: "ignored" })
            .eq("user_id", userId)
            .eq("pair_key", pairKey)
            .in("status", ["needs_review", "paired"])
          if (staleExpenseError) throw staleExpenseError
        }
        continue
      }
      const merchantContext = merchantContexts.get(capture.id)
      const merchantKey = merchantContext?.merchantKey || normalizeMerchantKey(capture.merchant)
      const ruleCategoryId = merchantContext?.ruleCategoryId || null
      const suggestedCategoryId = merchantContext?.suggestedCategoryId || null
      const deterministic = merchantContext?.deterministic || classifyExpenseMerchant(capture.merchant, categories || [])
      const directionCategoryId = merchantContext?.directionCategoryId || null
      const aiSuggestion = merchantSuggestionByCapture.get(capture.id) || null
      const aiCategoryId = aiSuggestion?.categoryId || null
      // Automatic posting is disabled: every newly captured expense requires manual confirmation.
      const categoryId = resolvedDirection === "unknown"
        ? null
        : directionCategoryId || ruleCategoryId || suggestedCategoryId ||
          deterministic.category?.id || aiCategoryId || null


      const account = resolveMappedAccount(
        capture,
        (accountMappings || []) as AccountSourceMapping[],
        (accounts || []) as AccountRow[],
      )

      // Persist the unambiguous single-account fallback as the user's default
      // for this newly discovered bank package. Existing inactive links stay disabled.
      const detectedBankSource = capture.sources.find((source) => !source.isWallet)
      const savedSourceMapping = detectedBankSource
        ? (accountMappings || []).find((mapping) =>
            mapping.source_app === detectedBankSource.sourceApp
          )
        : null
      if (account && detectedBankSource && !savedSourceMapping) {
        const { error: autoLinkError } = await supabase
          .from("account_notification_sources")
          .upsert({
            user_id: userId,
            source_app: detectedBankSource.sourceApp,
            source_label: detectedBankSource.label,
            account_id: account.id,
            is_active: true,
            updated_at: new Date().toISOString(),
          }, { onConflict: "user_id,source_app" })
        if (autoLinkError) throw autoLinkError
        accountMappings?.push({
          account_id: account.id,
          source_app: detectedBankSource.sourceApp,
          is_active: true,
        })
      }

      // Keep manual review idempotent when the bank alert arrives after Wallet
      // or when an older Preview APK has already created this expense.
      let transactionId: string | null = null
      let transactionAccountId: string | null = null
      let transactionCategoryId: string | null = null

      const { data: existingByPair, error: existingPairError } = await supabase
        .from("transactions")
        .select("id, account_id, category_id")
        .eq("user_id", userId)
        .eq("idempotency_key", pairKey)
        .eq("kind", "expense")
        .maybeSingle()
      if (existingPairError) throw existingPairError

      let existing = existingByPair
      if (!existing) {
        const { data: legacy, error: legacyError } = await supabase
          .from("transactions")
          .select("id, account_id, category_id")
          .eq("user_id", userId)
          .eq("idempotency_key", capture.id)
          .eq("kind", "expense")
          .maybeSingle()
        if (legacyError) throw legacyError
        existing = legacy
      }

      if (existing?.id) {
        transactionId = existing.id
        transactionAccountId = existing.account_id
        transactionCategoryId = existing.category_id


      }

      const resolvedCategoryId = transactionCategoryId || categoryId
      // A bank notification must never post or mutate an existing transaction.
      // All captured movements remain pending until the user confirms them.
      const autoPost = false
      pendingReview++

      const accountLabel = (accounts || []).find((item) => item.id === transactionAccountId)?.name ||
        account?.name || capture.accountLabel || null
      const amountLabel = (capture.amountCents / 100).toFixed(2).replace(".", ",")
      for (const source of capture.sources) {
        const fingerprint = await sha256(userId + "|" + capture.id + "|" + source.sourceApp)
        rows.push({
          user_id: userId,
          source_app: source.sourceApp,
          source_label: source.label,
          package_name: source.packageName,
          fingerprint,
          notification_title: notificationAnalysis?.description || capture.merchant,
          // Raw notification text is sent only to Cloudflare for classification and is never persisted.
          notification_text: (notificationAnalysis
            ? "IA: " + notificationAnalysis.direction + " · confianza " + notificationAnalysis.confidence.toFixed(2) + " · "
            : "IA no disponible; revisar dirección · ") +
            (notificationAnalysis?.counterparty ? notificationAnalysis.counterparty + " · " : "") +
            (notificationAnalysis?.description || ("Pago detectado: " + amountLabel + " EUR")) +
            " · " + source.label + " · Cuenta " + (accountLabel || "sin identificar"),
          occurred_at: capture.occurredAt,
          status: autoPost ? "posted" : "needs_review",
          pair_key: pairKey,
          parsed_merchant: notificationAnalysis?.description || capture.merchant,
          parsed_amount: captureAmount.amountCents === null ? null : captureAmount.amountCents / 100,
          amount_source: captureAmount.source,
          amount_mismatch: captureAmount.mismatch,
          currency_code: capture.currencyCode,
          category_id: resolvedCategoryId,
          category_suggestion: notificationAnalysis?.category || capture.categorySuggestion ||
            (categories || []).find((item) => item.id === resolvedCategoryId)?.name || null,
          account_label: accountLabel,
          account_id: transactionAccountId,
          payment_channel: capture.sources.some((item) => item.isWallet)
            ? "google_wallet"
            : source.sourceApp,
          matched_transaction_id: transactionId,
        })
      }
    }

    const { data: savedRows, error: saveError } = rows.length > 0
      ? await supabase
        .from("notification_capture_events")
        .upsert(rows, {
          onConflict: "user_id,source_app,fingerprint",
          // Local Android captures are replayed on every app launch. Never overwrite
          // a server-side review decision (posted/ignored) with needs_review.
          ignoreDuplicates: true,
        })
        .select("id")
      : { data: [], error: null }
    if (saveError) throw saveError

    let syncedIncomeCandidates = 0
    if (incomeCandidates.length > 0 || aiIncomeRows.length > 0) {
      const aiExpenseRows: Record<string, unknown>[] = []
      const incomeRows = [...aiIncomeRows, ...await Promise.all(incomeCandidates.map(async (candidate) => {
        const duplicateOfReclassifiedCapture = reclassifiedIncomeCaptures.some((capture) =>
          capture.sources.some((source) => source.sourceApp === candidate.sourceApp) &&
          candidate.amountCents !== null &&
          capture.amountCents === candidate.amountCents &&
          Math.abs(new Date(capture.occurredAt).getTime() - new Date(candidate.occurredAt).getTime()) <= 2_000
        )
        if (duplicateOfReclassifiedCapture) return null
        const notificationAnalysis = notificationAnalyses.get("income:" + candidate.id) || null
        const candidateAmount = resolveAmount({
          parserCents: candidate.amountCents,
          aiAmount: notificationAnalysis?.amount,
        })
        const explicitDirection = classifyExplicitBankNotificationDirection(candidate.notificationText)
        const resolvedDirection = explicitDirection || notificationAnalysis?.direction || null
        if (resolvedDirection !== "expense" && candidate.amountCents !== null) {
          const occurredAtMillis = new Date(candidate.occurredAt).getTime()
          if (Number.isFinite(occurredAtMillis)) {
            const { data: staleExpenseEvents, error: staleExpenseLookupError } = await supabase
              .from("notification_capture_events")
              .select("id")
              .eq("user_id", userId)
              .eq("source_app", candidate.sourceApp)
              .in("status", ["needs_review", "paired"])
              .eq("parsed_amount", candidate.amountCents / 100)
              .gte("occurred_at", new Date(occurredAtMillis - 5_000).toISOString())
              .lte("occurred_at", new Date(occurredAtMillis + 5_000).toISOString())
            if (staleExpenseLookupError) throw staleExpenseLookupError
            // Only hide the stale expense card when the time/source/amount match
            // exactly one row. Ambiguous identical movements remain for review.
            if (staleExpenseEvents?.length === 1) {
              const { error: staleExpenseUpdateError } = await supabase
                .from("notification_capture_events")
                .update({ status: "ignored" })
                .eq("user_id", userId)
                .eq("id", staleExpenseEvents[0].id)
                .in("status", ["needs_review", "paired"])
              if (staleExpenseUpdateError) throw staleExpenseUpdateError
            }
          }
        }
        if (resolvedDirection === "expense") {
          const expenseCategoryId = notificationAnalysis?.category
            ? categoryIds.get(normalizeText(notificationAnalysis.category)) || null
            : null
          aiExpenseRows.push({
            user_id: userId,
            source_app: candidate.sourceApp,
            source_label: candidate.sourceLabel,
            package_name: candidate.packageName,
            fingerprint: await sha256(userId + "|ai-expense|" + candidate.id),
            notification_title: notificationAnalysis?.description || candidate.reason,
            notification_text: "Dirección de gasto detectada · Pendiente de confirmación",
            occurred_at: candidate.occurredAt,
            status: "needs_review",
            pair_key: await sha256(userId + "|ai-expense-pair|" + candidate.id),
            parsed_merchant: notificationAnalysis?.description || "Movimiento bancario",
            parsed_amount: candidateAmount.amountCents === null ? null : candidateAmount.amountCents / 100,
            amount_source: candidateAmount.source,
            amount_mismatch: candidateAmount.mismatch,
            currency_code: "EUR",
            category_id: expenseCategoryId,
            category_suggestion: notificationAnalysis?.category || null,
            account_label: candidate.sourceLabel,
            account_id: null,
            payment_channel: candidate.sourceApp,
            matched_transaction_id: null,
          })
          return null
        }
        let suggestedCategory = resolvedDirection === "income" && notificationAnalysis?.category
          ? notificationAnalysis.category
          : candidate.suggestedCategory
        let classificationConfidence = candidate.classificationConfidence
        let classificationSource = suggestedCategory ? "on_device_rules" : "none"
        // Always validate/refine on-device suggestions against this user's actual
        // income categories. This also maps loan repayments to an available
        // Devoluciones/Reembolsos category instead of persisting a made-up label.
        const localSuggestion = classifyIncomeNotice(candidate.reason, incomeCategories || [])
        if (!explicitDirection && notificationAnalysis?.direction === "unknown") {
          suggestedCategory = null
          classificationConfidence = 0
          classificationSource = "cloudflare-workers-ai-ambiguous"
        } else if (resolvedDirection === "income" && notificationAnalysis?.category) {
          suggestedCategory = notificationAnalysis.category
          classificationConfidence = notificationAnalysis.confidence
          classificationSource = explicitDirection === "income"
            ? "explicit-bank-direction"
            : "cloudflare-workers-ai-direction"
        } else if (explicitDirection === "income") {
          classificationConfidence = 0.82
          classificationSource = "explicit-bank-direction"
        } else if (localSuggestion.category) {
          suggestedCategory = localSuggestion.category.name
          classificationConfidence = localSuggestion.confidence
          classificationSource = localSuggestion.source
        } else if (
          suggestedCategory &&
          !(incomeCategories || []).some((category) => category.name === suggestedCategory)
        ) {
          suggestedCategory = null
          classificationConfidence = 0
          classificationSource = "none"
        }
        return {
        user_id: userId,
        source_app: candidate.sourceApp,
        source_label: candidate.sourceLabel,
        fingerprint: await sha256(userId + "|income|" + candidate.id),
        amount: candidateAmount.amountCents === null ? null : candidateAmount.amountCents / 100,
        amount_source: candidateAmount.source,
        amount_mismatch: candidateAmount.mismatch,
        currency_code: "EUR",
        occurred_at: candidate.occurredAt,
        reason: !explicitDirection && notificationAnalysis?.direction === "unknown"
          ? "La IA no pudo determinar con seguridad la dirección. " + candidate.reason
          : notificationAnalysis?.description || (explicitDirection === "income"
            ? "Entrada de dinero detectada; confirma el origen antes de registrarla."
            : candidate.reason),
        suggested_category: suggestedCategory,
        classification_confidence: classificationConfidence,
        classification_source: classificationSource,
        status: "needs_review",
      }
      }))].filter(Boolean)
      const { data: savedIncomeRows, error: incomeSaveError } = incomeRows.length > 0
        ? await supabase
          .from("notification_income_candidates")
          .upsert(incomeRows, {
            onConflict: "user_id,fingerprint",
            ignoreDuplicates: true,
          })
          .select("id")
        : { data: [], error: null }
      if (incomeSaveError) throw incomeSaveError
      syncedIncomeCandidates = savedIncomeRows?.length || 0
      if (aiExpenseRows.length > 0) {
        const { error: aiExpenseSaveError } = await supabase
          .from("notification_capture_events")
          .upsert(aiExpenseRows, {
            onConflict: "user_id,source_app,fingerprint",
            ignoreDuplicates: true,
          })
        if (aiExpenseSaveError) throw aiExpenseSaveError
      }
    }

    return json({
      ok: true,
      syncedCaptures: captures.length,
      skippedCaptures: rejectedCaptures,
      syncedEvents: savedRows?.length || rows.length,
      syncedIncomeCandidates,
      autoPosted,
      pendingReview,
    }, 200, origin)
  } catch (error) {
    console.error("notification-capture-sync error:", error)
    return json({
      error: error instanceof Error
        ? error.message
        : "No se pudieron sincronizar las capturas.",
    }, 500, origin)
  }
})
