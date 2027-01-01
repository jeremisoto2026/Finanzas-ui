import { createClient } from "npm:@supabase/supabase-js@2.119.0"
import { corsHeaders as sharedCorsHeaders, handleCors } from "../_shared/cors.ts"
import { hasAiProcessingConsent } from "../_shared/ai-consent.js"
import { redactNotificationText } from "./notification-redactor.js"
import { resolveAmount } from "./amount-resolution.js"
import { accountCurrencyMatches, parseCaptureCurrency } from "./capture-currency.js"
import { looksLikeOwnAccountTransfer } from "./own-transfer.js"
import { runWithConcurrencyBudget, shouldRequestMerchantSuggestion } from "./ai-classification-scheduler.js"
import { merchantKeyFromName as normalizeMerchantKey } from "../_shared/merchant-normalizer.js"
import { classifyExpenseMerchant, classifyIncomeNotice, classifyExplicitBankNotificationDirection } from "./finance-intelligence.js"
import { classifyUnknownMerchantWithCloudflare, classifyBankNotificationWithCloudflare } from "./finance-ai.js"
import { buildUserCategoryExamples } from "./user-category-examples.js"
import { applyEnrichmentUpdates, buildEnrichmentUpdates, EXPENSE_ENRICHMENT_FIELDS, INCOME_ENRICHMENT_FIELDS } from "./capture-enrichment.js"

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
  currencyCode: string
  occurredAt: string
  accountLabel: string | null
  categorySuggestion: string | null
  sources: CaptureSource[]
  isPaired: boolean
  notificationText: string
}

/**
 * A bank-only notice is routed through its own app-to-account mapping.
 * Wallet-only is routed by the card issuer named in the notice (for example
 * "con Caixabank Visa"). Without an issuer, it uses the bank link only when
 * the user has exactly one active link. Anything ambiguous goes to manual review.
 */
function isEligibleBankAccount(account: AccountRow, currencyCode: string | null) {
  const accountType = String(account.account_type || "bank").toLowerCase()
  return account.is_active === true &&
    (currencyCode === null || accountCurrencyMatches(account, currencyCode)) &&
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
        item.id === savedMapping.account_id && isEligibleBankAccount(item, null)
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

  const issuer = normalizeText(String(capture.accountLabel || ""))
  if (issuer.length >= 2) {
    const eligibleAccounts = accounts.filter((item) =>
      isEligibleBankAccount(item, capture.currencyCode)
    )
    const issuerMatches = eligibleAccounts.filter((item) =>
      walletIssuerMatches(issuer, item.name) ||
      walletIssuerMatches(issuer, String(item.institution || ""))
    )
    if (issuerMatches.length === 1) return issuerMatches[0]
    // A named issuer that matches no single account must never fall back to
    // another bank's link: the user chooses the account during review.
    return null
  }

  // Wallet-only notices without an issuer can use an existing bank link only when exactly one is active.
  if (activeMappings.length !== 1) return null
  return accounts.find((item) =>
    item.id === activeMappings[0].account_id &&
    isEligibleBankAccount(item, null)
  ) || null
}

/** "caixabank" matches an account named "CaixaBank" or "Cuenta Caixa", never "BBVA". */
function walletIssuerMatches(issuer: string, value: string) {
  const candidate = normalizeText(value)
  if (!candidate) return false
  if (candidate === issuer) return true
  const compactIssuer = issuer.replace(/[^a-z0-9]/g, "")
  return candidate.split(/[^a-z0-9]+/).some((word) =>
    word.length >= 4 && (compactIssuer === word || compactIssuer.startsWith(word))
  )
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
  currencyCode: string
  occurredAt: string
  reason: string
  suggestedCategory: string | null
  classificationConfidence: number
  notificationText: string
}

function validateIncomeCandidate(value: unknown, redactPeople = true): ValidIncomeCandidate {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Un posible ingreso tiene un formato incorrecto.")
  }
  const item = value as Record<string, unknown>
  const id = String(item.id || "")
  if (!UUID_PATTERN.test(id)) throw new Error("Un posible ingreso no tiene un identificador válido.")

  const sourceApp = String(item.sourceApp || "").trim()
  const packageName = String(item.packageName || "").trim()
  const sourceLabel = String(item.sourceLabel || "").trim().replace(/\s+/g, " ").slice(0, 100)
  const known = KNOWN_SOURCES[sourceApp]
  // Google Wallet only sends refunds here ("Se ha reembolsado en la tarjeta…").
  const validKnown = Boolean(known && known.packageName === packageName)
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
  const currencyCode = parseCaptureCurrency(item.currencyCode)
  const occurredAtMillis = Number(item.occurredAtMillis)
  if (!Number.isFinite(occurredAtMillis) || occurredAtMillis < 1_500_000_000_000 ||
    occurredAtMillis > Date.now() + 10 * 60 * 1000) {
    throw new Error("La fecha del posible ingreso no es válida.")
  }
  const reason = redactNotificationText(String(item.reason || "").trim().slice(0, 240), { redactPeople })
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
    currencyCode,
    occurredAt: new Date(occurredAtMillis).toISOString(),
    reason,
    suggestedCategory,
    classificationConfidence,
    notificationText: redactNotificationText(item.notificationText, { redactPeople }),
  }
}

function validateCapture(value: unknown, redactPeople = true): ValidCapture {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Una captura tiene un formato incorrecto.")
  }

  const item = value as Record<string, unknown>
  const id = String(item.id || "")
  if (!UUID_PATTERN.test(id)) {
    throw new Error("Una captura no tiene un identificador válido.")
  }

  const merchant = redactNotificationText(String(item.merchant || "").trim().slice(0, 160), { redactPeople })
  if (merchant.length < 2) {
    throw new Error("Una captura no contiene un comercio válido.")
  }

  const amountCents = Number(item.amountCents)
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 100_000_000) {
    throw new Error("Una captura no contiene un importe válido.")
  }

  const currencyCode = parseCaptureCurrency(item.currencyCode)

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
  // A capture comes from one bank app, from Google Wallet, or from both when
  // the same purchase was notified twice. Never two banks or two wallets.
  if (bankSources.length > 1 || walletSources.length > 1) {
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
    currencyCode,
    occurredAt: new Date(occurredAtMillis).toISOString(),
    accountLabel,
    categorySuggestion,
    sources,
    isPaired: sources.length > 1 && item.isPaired === true,
    notificationText: redactNotificationText(item.notificationText, { redactPeople }),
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
    const redactTransferNames = body.redactTransferNames !== false
    const captures: ValidCapture[] = []
    let rejectedCaptures = 0
    for (const rawCapture of rawCaptures) {
      try {
        captures.push(validateCapture(rawCapture, redactTransferNames))
      } catch (captureError) {
        rejectedCaptures++
        console.warn(
          "Se omitió una captura local no válida; el resto del lote seguirá sincronizándose.",
          captureError instanceof Error ? captureError.message : "Error de validación",
        )
      }
    }
    const incomeCandidates: ValidIncomeCandidate[] = []
    for (const rawCandidate of rawIncomeCandidates) {
      try {
        incomeCandidates.push(validateIncomeCandidate(rawCandidate, redactTransferNames))
      } catch (candidateError) {
        console.warn(
          "Se omitió un posible ingreso no válido; el resto del lote seguirá sincronizándose.",
          candidateError instanceof Error ? candidateError.message : "Error de validación",
        )
      }
    }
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
      .select("merchant_key, merchant_name, category_id, confidence, source, updated_at")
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
    // Rules saved on the web before 1.0.59 used another key; also find them by their name.
    for (const rule of merchantRules || []) {
      const key = normalizeMerchantKey(String(rule.merchant_name || ""))
      if (key.length >= 2 && !rulesByKey.has(key)) rulesByKey.set(key, rule)
    }
    // Rules learned from confirmations (7.4) are keyed by the reviewed merchant name, which may be
    // the parser merchant or the AI description; look up both so either source finds the rule.
    const findSavedMerchantRule = (rules: Map<string, any>, names: string[]) => {
      for (const name of names) {
        const key = normalizeMerchantKey(String(name || ""))
        const rule = key.length >= 2 ? rules.get(key) || rules.get(name) : null
        if (rule) return rule
      }
      return null
    }
    // Up to 20 confirmed merchant → category pairs (no amounts) used as prompt preferences.
    const userCategoryExamples = aiProcessingConsent
      ? buildUserCategoryExamples({ rules: merchantRules || [], categories: [...(categories || []), ...(incomeCategories || [])] })
      : []

    const rows: Record<string, unknown>[] = []
    let autoPosted = 0
    let pendingReview = 0
    const MAX_AI_CLASSIFICATIONS_PER_SYNC = 20
    const analyzedAt = new Date().toISOString()
    const aiDeadlineAt = Date.now() + 20_000
    // Own-account transfers are flagged deterministically and never sent to the AI.
    const ownTransferIds = new Set([
      ...captures
        .filter((capture) => looksLikeOwnAccountTransfer(capture.notificationText + " " + capture.merchant))
        .map((capture) => capture.id),
      ...incomeCandidates
        .filter((candidate) => looksLikeOwnAccountTransfer(candidate.notificationText))
        .map((candidate) => candidate.id),
    ])
    const aiDirectionTasks = [
      ...captures.map((capture) => ({ id: capture.id, notificationText: capture.notificationText })),
      ...incomeCandidates.map((candidate) => ({ id: candidate.id, notificationText: candidate.notificationText })),
    ].filter((item) => aiProcessingConsent && Boolean(item.notificationText) && !ownTransferIds.has(item.id))
    // Paid AI calls are charged one by one against the user's own daily AI allowance
    // ("notification-ai"), not per synchronization request. When it is spent, the
    // deterministic rules handle the rest of the batch.
    const reserveAiCalls = async (wanted: number) => {
      const requested = Math.max(0, Math.min(MAX_AI_CLASSIFICATIONS_PER_SYNC, Math.floor(wanted)))
      if (requested === 0) return 0
      const { data, error } = await supabase.rpc("consume_user_rate_limit_units", {
        p_scope: "notification-ai",
        p_units: requested,
      })
      if (error) {
        console.warn("No se pudo reservar cupo de IA; se usan las reglas sin IA.", error.code || "")
        return 0
      }
      return Math.max(0, Math.min(requested, Number(data) || 0))
    }
    const directionAllowance = await reserveAiCalls(aiDirectionTasks.length)
    const directionBatch = await runWithConcurrencyBudget(
      aiDirectionTasks.slice(0, directionAllowance),
      async (item) => {
        const startedAt = Date.now()
        const result = await classifyBankNotificationWithCloudflare({
          notificationText: item.notificationText,
          expenseCategories: categories || [],
          incomeCategories: incomeCategories || [],
          userExamples: userCategoryExamples,
        })
        return result ? { ...result, latencyMs: Date.now() - startedAt } : null
      },
      { concurrency: 3, maxCalls: directionAllowance, deadlineAt: aiDeadlineAt, minimumRemainingMs: 8_100 },
    )
    const directionById = new Map<string, (NonNullable<Awaited<ReturnType<typeof classifyBankNotificationWithCloudflare>>> & { latencyMs?: number })>()
    aiDirectionTasks.forEach((item, index) => {
      const result = directionBatch.results[index]
      if (!result) return
      // The model can echo names, IBANs or phone numbers: apply the same redaction as the
      // notification text before anything it returns is stored.
      directionById.set(item.id, {
        ...result,
        counterparty: result.counterparty
          ? (redactTransferNames ? "[PERSONA]" : redactNotificationText(result.counterparty, { redactPeople: false }))
          : result.counterparty,
        description: result.description
          ? redactNotificationText(result.description, { redactPeople: redactTransferNames })
          : result.description,
      })
    })
    let aiClassificationsUsed = directionBatch.started
    const attemptedAiIds = new Set(aiDirectionTasks.slice(0, directionBatch.started).map((item) => item.id))
    const decisionRows: Record<string, unknown>[] = []

    const merchantCacheKeys = [...new Set(captures.map((capture) =>
      normalizeMerchantKey(capture.merchant)
    ).filter((key) => key.length >= 2))]
    const { data: cachedMerchantSuggestions, error: cacheReadError } = merchantCacheKeys.length > 0
      ? await supabase.from("ai_merchant_suggestion_cache")
        .select("merchant_key, category_id, confidence")
        .eq("user_id", userId)
        .in("merchant_key", merchantCacheKeys)
        .gt("expires_at", new Date().toISOString())
      : { data: [], error: null }
    if (cacheReadError) throw cacheReadError
    const cachedSuggestionsByKey = new Map((cachedMerchantSuggestions || []).map((item) => [
      String(item.merchant_key),
      {
        categoryId: item.category_id,
        confidence: Number(item.confidence),
        source: "ai-cache",
        requiresReview: true,
      },
    ]))

    const scheduledMerchantKeys = new Set<string>()
    const merchantTasks = captures.flatMap((capture) => {
      if (ownTransferIds.has(capture.id)) return []
      const analysis = directionById.get(capture.id)
      const direction = classifyExplicitBankNotificationDirection(capture.notificationText) || analysis?.direction || null
      const merchantKey = normalizeMerchantKey(capture.merchant)
      const savedRule = findSavedMerchantRule(rulesByKey, [capture.merchant, merchantKey])
      const hasConfirmedRule = savedRule &&
        Number(savedRule.confidence || 0) >= 0.9 &&
        expenseCategoryIds.has(savedRule.category_id)
      const hasCategorySuggestion = Boolean(capture.categorySuggestion &&
        categoryIds.has(normalizeText(capture.categorySuggestion)))
      const hasDeterministicCategory = Boolean(classifyExpenseMerchant(capture.merchant, categories || []).category)
      const hasDirectionCategory = Boolean(analysis?.category &&
        categoryIds.has(normalizeText(analysis.category)))
      const shouldRequest = shouldRequestMerchantSuggestion({
        aiConsent: aiProcessingConsent,
        direction,
        hasDirectionCategory,
        hasConfirmedRule: Boolean(hasConfirmedRule),
        hasUserCategorySuggestion: hasCategorySuggestion,
        hasDeterministicCategory,
        hasCachedSuggestion: cachedSuggestionsByKey.has(merchantKey) || scheduledMerchantKeys.has(merchantKey),
        merchantKey,
      })
      if (!shouldRequest) return []
      scheduledMerchantKeys.add(merchantKey)
      return [{ id: capture.id, merchantKey, merchant: capture.merchant }]
    })
    const merchantAllowance = await reserveAiCalls(
      Math.min(merchantTasks.length, MAX_AI_CLASSIFICATIONS_PER_SYNC - aiClassificationsUsed),
    )
    const merchantBatch = await runWithConcurrencyBudget(
      merchantTasks,
      (item) => classifyUnknownMerchantWithCloudflare({ merchant: item.merchant, categories: categories || [], userExamples: userCategoryExamples }),
      {
        concurrency: 3,
        maxCalls: merchantAllowance,
        deadlineAt: aiDeadlineAt,
        minimumRemainingMs: 8_100,
      },
    )
    aiClassificationsUsed += merchantBatch.started
    const merchantSuggestionsByKey = new Map<string, { categoryId: string; category: string; confidence: number; source: string; requiresReview: true }>()
    const cacheWrites: Record<string, unknown>[] = []
    merchantTasks.forEach((item, index) => {
      const suggestion = merchantBatch.results[index]
      const categoryId = suggestion ? categoryIds.get(normalizeText(suggestion.category)) : null
      if (!suggestion || !categoryId || suggestion.confidence >= 0.9) return
      const value = {
        categoryId,
        category: suggestion.category,
        confidence: suggestion.confidence,
        source: "cloudflare-workers-ai",
        requiresReview: true as const,
      }
      merchantSuggestionsByKey.set(item.merchantKey, value)
      cacheWrites.push({
        user_id: userId,
        merchant_key: item.merchantKey,
        category_id: categoryId,
        confidence: Math.min(0.899, suggestion.confidence),
        expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      })
    })
    if (cacheWrites.length > 0) {
      const { error: cacheWriteError } = await supabase.from("ai_merchant_suggestion_cache")
        .upsert(cacheWrites, { onConflict: "user_id,merchant_key" })
      if (cacheWriteError) throw cacheWriteError
    }

    const aiIncomeRows: Record<string, unknown>[] = []
    const reclassifiedIncomeCaptures: ValidCapture[] = []

    for (const capture of captures) {
      const pairKey = await sha256(userId + "|" + capture.id)
      const notificationAnalysis = directionById.get(capture.id) || null
      const amountResolution = resolveAmount({
        parserCents: capture.amountCents,
        aiAmount: notificationAnalysis?.amount,
        parserCurrency: capture.currencyCode,
        aiCurrency: notificationAnalysis?.currency,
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
          .limit(1)
          .maybeSingle()
        if (existingExpenseError) throw existingExpenseError

        if (!existingExpense?.id) {
          const source = capture.sources[0]
          const matchingIncomeCandidate = source && incomeCandidates.find((candidate) =>
            candidate.sourceApp === source.sourceApp &&
            candidate.amountCents !== null &&
            candidate.amountCents === capture.amountCents &&
            Math.abs(new Date(candidate.occurredAt).getTime() - new Date(capture.occurredAt).getTime()) <= 2_000
          )
          const incomeFingerprint = matchingIncomeCandidate
            ? await sha256(userId + "|income|" + matchingIncomeCandidate.id)
            : await sha256(userId + "|ai-income|" + capture.id)
          const localIncomeSuggestion = classifyIncomeNotice(capture.notificationText, incomeCategories || [])
          if (source && !matchingIncomeCandidate) {
            aiIncomeRows.push({
              user_id: userId,
              source_app: source.sourceApp,
              source_label: source.label,
              fingerprint: incomeFingerprint,
              amount: amountResolution.amountCents === null ? null : amountResolution.amountCents / 100,
              suggested_amount: amountResolution.suggestedAmountCents === null ? null : amountResolution.suggestedAmountCents / 100,
              amount_source: amountResolution.source,
              amount_mismatch: amountResolution.mismatch,
              currency_code: capture.currencyCode,
              occurred_at: capture.occurredAt,
              reason: (notificationAnalysis?.description || "Entrada de dinero detectada; confirma el origen antes de registrarla") + (amountResolution.mismatch ? " La IA sugirió un importe distinto; prevalece el importe extraído por el banco y requiere revisión." : ""),
              suggested_category: notificationAnalysis?.category || localIncomeSuggestion.categoryName,
              classification_confidence: notificationAnalysis?.confidence ?? 0.82,
              classification_source: explicitDirection === "income"
                ? "explicit-bank-direction"
                : "cloudflare-workers-ai-direction",
              status: "needs_review",
              ai_analyzed_at: notificationAnalysis ? analyzedAt : null,
              own_transfer_hint: ownTransferIds.has(capture.id),
            })
            reclassifiedIncomeCaptures.push(capture)
          }
          decisionRows.push({
            user_id: userId,
            capture_fingerprint: incomeFingerprint,
            capture_kind: "income",
            decision_source: explicitDirection ? "deterministic" : notificationAnalysis ? "ai" : "none",
            regex_direction: explicitDirection,
            ai_direction: notificationAnalysis?.direction ?? null,
            ai_confidence: notificationAnalysis?.confidence ?? null,
            ai_disagreed: Boolean(explicitDirection && notificationAnalysis && notificationAnalysis.direction !== explicitDirection),
            ai_model: notificationAnalysis?.model ?? null,
            ai_latency_ms: notificationAnalysis?.latencyMs ?? null,
            ai_failed: attemptedAiIds.has(capture.id) && !notificationAnalysis,
            expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
          })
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
      const merchantKey = normalizeMerchantKey(capture.merchant)
      const savedRule = findSavedMerchantRule(rulesByKey, [capture.merchant, merchantKey])
      const ruleCategoryId = savedRule &&
        Number(savedRule.confidence || 0) >= 0.9 &&
        expenseCategoryIds.has(savedRule.category_id)
        ? savedRule.category_id
        : null
      const suggestedCategoryId = capture.categorySuggestion
        ? categoryIds.get(normalizeText(capture.categorySuggestion)) || null
        : null
      const deterministic = classifyExpenseMerchant(capture.merchant, categories || [])
      // For unknown merchants, Cloudflare Workers AI receives only the merchant label
      // and allowed categories; redacted alert text is used only by direction analysis.
      const directionCategoryId = resolvedDirection === "expense" && notificationAnalysis?.category
        ? categoryIds.get(normalizeText(notificationAnalysis.category)) || null
        : null
      const cachedMerchantSuggestion = cachedSuggestionsByKey.get(merchantKey)
      const freshMerchantSuggestion = merchantSuggestionsByKey.get(merchantKey)
      const aiSuggestion = freshMerchantSuggestion || (cachedMerchantSuggestion
        ? {
            category: (categories || []).find((item) => item.id === cachedMerchantSuggestion.categoryId)?.name || null,
            confidence: cachedMerchantSuggestion.confidence,
            source: cachedMerchantSuggestion.source,
            requiresReview: true,
          }
        : null)
      const aiCategoryId = aiSuggestion?.category
        ? categoryIds.get(normalizeText(aiSuggestion.category)) || null
        : freshMerchantSuggestion?.categoryId || cachedMerchantSuggestion?.categoryId || null
      // Automatic posting is disabled: every newly captured expense requires manual confirmation.
      const categoryId = resolvedDirection === "unknown"
        ? null
        // A rule the user confirmed twice (confidence >= 0.9) wins over the AI suggestion.
        : ruleCategoryId || directionCategoryId || suggestedCategoryId ||
          deterministic.category?.id || aiCategoryId || null


      decisionRows.push({
        user_id: userId,
        capture_fingerprint: pairKey,
        capture_kind: "expense",
        decision_source: explicitDirection ? "deterministic" : notificationAnalysis ? "ai" : "none",
        regex_direction: explicitDirection,
        ai_direction: notificationAnalysis?.direction ?? null,
        ai_confidence: notificationAnalysis?.confidence ?? null,
        ai_disagreed: Boolean(explicitDirection && notificationAnalysis && notificationAnalysis.direction !== explicitDirection),
        ai_model: notificationAnalysis?.model ?? null,
        ai_latency_ms: notificationAnalysis?.latencyMs ?? null,
        ai_failed: attemptedAiIds.has(capture.id) && !notificationAnalysis,
        expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      })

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
          notification_title: (amountResolution.mismatch ? "Discrepancia de importe · " : "") + (notificationAnalysis?.description || capture.merchant),
          // Redacted notification text may be sent to Cloudflare only after consent verification; it is never persisted.
          notification_text: (amountResolution.mismatch ? "La IA sugirió un importe distinto; prevalece el importe extraído por el parser · " : "") + (notificationAnalysis
            ? "IA: " + notificationAnalysis.direction + " · confianza " + notificationAnalysis.confidence.toFixed(2) + " · "
            : "IA no disponible; revisar dirección · ") +
            (notificationAnalysis?.counterparty ? notificationAnalysis.counterparty + " · " : "") +
            (notificationAnalysis?.description || ("Pago detectado: " + amountLabel + " " + capture.currencyCode)) +
            " · " + source.label + " · Cuenta " + (accountLabel || "sin identificar"),
          occurred_at: capture.occurredAt,
          status: autoPost ? "posted" : "needs_review",
          ai_analyzed_at: notificationAnalysis ? analyzedAt : null,
          own_transfer_hint: ownTransferIds.has(capture.id),
          pair_key: pairKey,
          parsed_merchant: notificationAnalysis?.description || capture.merchant,
          parsed_amount: capture.amountCents / 100,
          suggested_amount: amountResolution.mismatch && amountResolution.suggestedAmountCents !== null
            ? amountResolution.suggestedAmountCents / 100
            : null,
          amount_source: amountResolution.source,
          amount_mismatch: amountResolution.mismatch,
          currency_code: capture.currencyCode,
          category_id: resolvedCategoryId,
          category_suggestion: notificationAnalysis?.category || capture.categorySuggestion ||
            (categories || []).find((item) => item.id === resolvedCategoryId)?.name || null,
          account_label: accountLabel,
          // The resolved account is only a pre-selection for the review screen
          // (for example, the CaixaBank account named by a Google Wallet notice).
          // Nothing is posted until the user confirms it.
          account_id: transactionAccountId || account?.id || null,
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
    let enrichedRows = await applyEnrichmentUpdates(supabase, "notification_capture_events", userId,
      buildEnrichmentUpdates(rows, { fields: EXPENSE_ENRICHMENT_FIELDS, keyFields: ["source_app", "fingerprint"] }))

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
        const notificationAnalysis = directionById.get(candidate.id) || null
        const explicitDirection = classifyExplicitBankNotificationDirection(candidate.notificationText)
        const resolvedDirection = explicitDirection || notificationAnalysis?.direction || null
        const candidateAmountResolution = resolveAmount({
          parserCents: candidate.amountCents,
          aiAmount: notificationAnalysis?.amount,
          parserCurrency: candidate.amountCents === null ? null : candidate.currencyCode,
          aiCurrency: notificationAnalysis?.currency,
        })
        // A Wallet refund is a different notice from its purchase: never hide the
        // purchase because both have the same amount and arrived close together.
        const isWalletCandidate = Boolean(KNOWN_SOURCES[candidate.sourceApp]?.isWallet)
        if (resolvedDirection !== "expense" && candidate.amountCents !== null && !isWalletCandidate) {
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
          const expensePairKey = await sha256(userId + "|ai-expense-pair|" + candidate.id)
          decisionRows.push({
            user_id: userId,
            capture_fingerprint: expensePairKey,
            capture_kind: "expense",
            decision_source: explicitDirection ? "deterministic" : notificationAnalysis ? "ai" : "none",
            regex_direction: explicitDirection,
            ai_direction: notificationAnalysis?.direction ?? null,
            ai_confidence: notificationAnalysis?.confidence ?? null,
            ai_disagreed: Boolean(explicitDirection && notificationAnalysis && notificationAnalysis.direction !== explicitDirection),
            ai_model: notificationAnalysis?.model ?? null,
            ai_latency_ms: notificationAnalysis?.latencyMs ?? null,
            ai_failed: attemptedAiIds.has(candidate.id) && !notificationAnalysis,
            expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
          })
          aiExpenseRows.push({
            user_id: userId,
            source_app: candidate.sourceApp,
            source_label: candidate.sourceLabel,
            package_name: candidate.packageName,
            fingerprint: await sha256(userId + "|ai-expense|" + candidate.id),
            notification_title: (candidateAmountResolution.mismatch
              ? "Discrepancia de importe · "
              : candidateAmountResolution.source === "ai" ? "Importe sugerido por IA · " : "") +
              (notificationAnalysis?.description || candidate.reason),
            notification_text: "Dirección de gasto detectada · Pendiente de confirmación",
            occurred_at: candidate.occurredAt,
            status: "needs_review",
            ai_analyzed_at: notificationAnalysis ? analyzedAt : null,
            own_transfer_hint: ownTransferIds.has(candidate.id),
            pair_key: expensePairKey,
            parsed_merchant: notificationAnalysis?.description || "Movimiento bancario",
            parsed_amount: candidateAmountResolution.amountCents === null
              ? null
              : candidateAmountResolution.amountCents / 100,
            suggested_amount: candidateAmountResolution.suggestedAmountCents === null
              ? null
              : candidateAmountResolution.suggestedAmountCents / 100,
            amount_source: candidateAmountResolution.source,
            amount_mismatch: candidateAmountResolution.mismatch,
            currency_code: candidate.amountCents === null
              ? (notificationAnalysis?.currency || candidate.currencyCode)
              : candidate.currencyCode,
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
        const incomeFingerprint = await sha256(userId + "|income|" + candidate.id)
        decisionRows.push({
          user_id: userId,
          capture_fingerprint: incomeFingerprint,
          capture_kind: "income",
          decision_source: explicitDirection ? "deterministic" : notificationAnalysis ? "ai" : "none",
          regex_direction: explicitDirection,
          ai_direction: notificationAnalysis?.direction ?? null,
          ai_confidence: notificationAnalysis?.confidence ?? null,
          ai_disagreed: Boolean(explicitDirection && notificationAnalysis && notificationAnalysis.direction !== explicitDirection),
          ai_model: notificationAnalysis?.model ?? null,
          ai_latency_ms: notificationAnalysis?.latencyMs ?? null,
          ai_failed: attemptedAiIds.has(candidate.id) && !notificationAnalysis,
          expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
        })
        return {
        user_id: userId,
        source_app: candidate.sourceApp,
        source_label: candidate.sourceLabel,
        fingerprint: incomeFingerprint,
        amount: candidateAmountResolution.amountCents === null
          ? null
          : candidateAmountResolution.amountCents / 100,
        suggested_amount: candidateAmountResolution.suggestedAmountCents === null
          ? null
          : candidateAmountResolution.suggestedAmountCents / 100,
        amount_source: candidateAmountResolution.source,
        amount_mismatch: candidateAmountResolution.mismatch,
        currency_code: candidate.amountCents === null
          ? (notificationAnalysis?.currency || candidate.currencyCode)
          : candidate.currencyCode,
        occurred_at: candidate.occurredAt,
        reason: (!explicitDirection && notificationAnalysis?.direction === "unknown"
          ? "La IA no pudo determinar con seguridad la dirección. " + candidate.reason
          : notificationAnalysis?.description || (explicitDirection === "income"
            ? "Entrada de dinero detectada; confirma el origen antes de registrarla."
            : candidate.reason)) +
          (candidateAmountResolution.mismatch
            ? " La IA sugirió un importe distinto; prevalece el importe extraído por el banco y requiere revisión."
            : candidateAmountResolution.source === "ai"
              ? " La IA sugiere un importe, pero debes introducirlo o confirmarlo manualmente antes de registrar."
              : ""),
        suggested_category: suggestedCategory,
        classification_confidence: classificationConfidence,
        classification_source: classificationSource,
        status: "needs_review",
        ai_analyzed_at: notificationAnalysis ? analyzedAt : null,
        own_transfer_hint: ownTransferIds.has(candidate.id),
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
      enrichedRows += await applyEnrichmentUpdates(supabase, "notification_income_candidates", userId,
        buildEnrichmentUpdates(incomeRows, { fields: INCOME_ENRICHMENT_FIELDS, keyFields: ["fingerprint"] }))
      syncedIncomeCandidates = savedIncomeRows?.length || 0
      if (aiExpenseRows.length > 0) {
        const { error: aiExpenseSaveError } = await supabase
          .from("notification_capture_events")
          .upsert(aiExpenseRows, {
            onConflict: "user_id,source_app,fingerprint",
            ignoreDuplicates: true,
          })
        if (aiExpenseSaveError) throw aiExpenseSaveError
        enrichedRows += await applyEnrichmentUpdates(supabase, "notification_capture_events", userId,
          buildEnrichmentUpdates(aiExpenseRows, { fields: EXPENSE_ENRICHMENT_FIELDS, keyFields: ["source_app", "fingerprint"] }))
      }
    }

    if (decisionRows.length > 0) {
      const { error: decisionLogError } = await supabase
        .from("notification_capture_decisions")
        .upsert(decisionRows, {
          onConflict: "user_id,capture_fingerprint",
          ignoreDuplicates: true,
        })
      if (decisionLogError) {
        console.warn("No se pudieron guardar algunas decisiones de captura:", decisionLogError.message)
      }
    }

    return json({
      ok: true,
      syncedCaptures: captures.length,
      loggedDecisions: decisionRows.length,
      skippedCaptures: rejectedCaptures,
      syncedEvents: savedRows?.length || rows.length,
      syncedIncomeCandidates,
      enrichedRows,
      autoPosted,
      pendingReview,
    }, 200, origin)
  } catch (error) {
    // Database errors can quote row values: log only their kind and code.
    console.error(
      "notification-capture-sync error:",
      error instanceof Error ? error.name : "unknown",
      (error as { code?: string })?.code || "",
    )
    return json({ error: "No se pudieron sincronizar las capturas. Inténtalo de nuevo más tarde." }, 500, origin)
  }
})
