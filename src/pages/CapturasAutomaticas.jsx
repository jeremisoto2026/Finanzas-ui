import FinanceSelect from '@/components/ui/FinanceSelect'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Link2,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  getLocalCaptureState,
  isFinanzasAndroid,
  listenForCaptureChanges,
  getBankAppAuthorizationState,
  saveBankAppAuthorizations,
} from '@/lib/native-captures'
import { supabase } from '@/lib/supabase'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { getAccountMappingSuggestion, getAccountOptionLabel, getBankSourceLabel, isExactAccountNameMatch } from '@/lib/account-notification-mapping'
import { findFixedPaymentReconciliation } from '@/lib/fixed-payment-reconciliation'

const SOURCE_LABELS = {
  revolut: 'Revolut',
  bbva: 'BBVA',
  google_wallet: 'Google Wallet',
}

const KNOWN_FINANCIAL_APPS = {
  'com.bbva.bbvacontigo': { type: 'Banco', name: 'BBVA', confidence: 'alta' },
  'es.lacaixa.mobile.android.newwapicon': { type: 'Banco', name: 'CaixaBank', confidence: 'alta' },
  'com.santander.app': { type: 'Banco', name: 'Santander', confidence: 'alta' },
  'com.bankinter.launcher': { type: 'Banco', name: 'Bankinter', confidence: 'alta' },
  'es.ingdirect.android': { type: 'Banco', name: 'ING', confidence: 'alta' },
  'com.revolut.revolut': { type: 'Banco y pagos', name: 'Revolut', confidence: 'alta' },
  'de.number26.android': { type: 'Banco', name: 'N26', confidence: 'alta' },
  'com.paypal.android.p2pmobile': { type: 'Pagos', name: 'PayPal', confidence: 'alta' },
  'com.transferwise.android': { type: 'Pagos', name: 'Wise', confidence: 'alta' },
}

function suggestFinancialApp(app, catalog = KNOWN_FINANCIAL_APPS) {
  const packageName = String(app?.packageName || '').toLowerCase()
  return catalog[packageName] || null
}

const formatAmount = (amount, currencyCode = 'EUR') => new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: currencyCode || 'EUR',
}).format(Number(amount || 0))

const formatDate = (value) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible'
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function groupRemoteEvents(events) {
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
      return {
        id: first.pair_key || first.id,
        accountId: items.find((item) => item.account_id)?.account_id || null,
        merchant: first.parsed_merchant || first.notification_title || 'Comercio no identificado',
        amount: Number(first.parsed_amount || 0),
        currencyCode: String(first.currency_code || 'EUR').trim(),
        occurredAt: first.occurred_at,
        sources,
        categorySuggestion: first.category_suggestion || null,
        eventIds: items.map((item) => item.id),
        accountLabel: items.find((item) => item.account_label)?.account_label || null,
        paymentChannel: first.payment_channel || null,
        isPaired: sources.length > 1 || items.some((item) => item.status === 'paired'),
      }
    })
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())
}

export default function CapturasAutomaticas({ mode = 'review' } = {}) {
  const isNative = isFinanzasAndroid()
  const [remoteEvents, setRemoteEvents] = useState([])
  const [incomeReviewItems, setIncomeReviewItems] = useState([])
  const [bankApps, setBankApps] = useState([])
  const [authorizedBankPackages, setAuthorizedBankPackages] = useState([])
  const [savingBankApps, setSavingBankApps] = useState(false)
  const [bankAppsFilter, setBankAppsFilter] = useState('')
  const [financialAppsCatalog, setFinancialAppsCatalog] = useState(KNOWN_FINANCIAL_APPS)
  const [catalogStatus, setCatalogStatus] = useState('local')
  const [accounts, setAccounts] = useState([])
  const [accountMappings, setAccountMappings] = useState([])
  const [categories, setCategories] = useState([])
  const [incomeCategories, setIncomeCategories] = useState([])
  const [mappingSource, setMappingSource] = useState('revolut')
  const [mappingAccountId, setMappingAccountId] = useState('')
  const [mappingSelectionTouched, setMappingSelectionTouched] = useState(false)
  const [mappingFeedback, setMappingFeedback] = useState('')
  const [savingMapping, setSavingMapping] = useState(false)
  const autoSaveAttemptRef = useRef('')
  const [accountSelections, setAccountSelections] = useState({})
  const [categorySelections, setCategorySelections] = useState({})
  const [incomeAccountSelections, setIncomeAccountSelections] = useState({})
  const [incomeCategorySelections, setIncomeCategorySelections] = useState({})
  const [savingReviewId, setSavingReviewId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingFixedLink, setPendingFixedLink] = useState(null)
  const [savingFixedLinkId, setSavingFixedLinkId] = useState(null)

  useEffect(() => {
    let active = true
    const catalogUrl = 'https://raw.githubusercontent.com/jeremisoto2026/Finanzas-ui/feat/notificaciones-directas-badges-ajustes/public/financial-apps-catalog.json'
    fetch(catalogUrl, { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) throw new Error('No se pudo actualizar el catálogo')
        return response.json()
      })
      .then((payload) => {
        if (!Array.isArray(payload?.apps)) throw new Error('Catálogo financiero no válido')
        const nextCatalog = Object.fromEntries(payload.apps
          .filter((entry) => typeof entry?.packageName === 'string' && entry.packageName.trim())
          .map((entry) => [entry.packageName.toLowerCase(), {
            type: entry.type || 'Servicio financiero',
            name: entry.name || null,
            confidence: 'alta',
          }]))
        if (active && Object.keys(nextCatalog).length > 0) {
          setFinancialAppsCatalog(nextCatalog)
          setCatalogStatus('online')
        }
      })
      .catch(() => {
        if (active) setCatalogStatus('local')
      })
    return () => { active = false }
  }, [])

  const sourceLabelMap = useMemo(() => {
    const labels = { ...SOURCE_LABELS }
    for (const mapping of accountMappings) {
      if (mapping.source_app && mapping.source_label) {
        labels[mapping.source_app] = mapping.source_label
      }
    }
    for (const event of remoteEvents) {
      if (event.source_app && event.source_label) {
        labels[event.source_app] = event.source_label
      }
    }
    for (const candidate of incomeReviewItems) {
      if (candidate.source_app && candidate.source_label) {
        labels[candidate.source_app] = candidate.source_label
      }
    }
    return labels
  }, [accountMappings, remoteEvents, incomeReviewItems])

  const mappingSourceLabel = sourceLabelMap[mappingSource] ||
    getBankSourceLabel(mappingSource, sourceLabelMap)
  const availableBankSources = useMemo(() => {
    const sources = new Set(['revolut', 'bbva'])
    for (const mapping of accountMappings) {
      if (mapping.source_app && mapping.source_app !== 'google_wallet') sources.add(mapping.source_app)
    }
    for (const event of remoteEvents) {
      if (event.source_app && event.source_app !== 'google_wallet') sources.add(event.source_app)
    }
    for (const candidate of incomeReviewItems) {
      if (candidate.source_app && candidate.source_app !== 'google_wallet') sources.add(candidate.source_app)
    }
    return [...sources].sort((a, b) =>
      getBankSourceLabel(a, sourceLabelMap).localeCompare(getBankSourceLabel(b, sourceLabelMap), 'es')
    )
  }, [accountMappings, remoteEvents, incomeReviewItems, sourceLabelMap])

  const reviewItems = useMemo(() => groupRemoteEvents(remoteEvents), [remoteEvents])
  const pendingMovementCount = reviewItems.length + incomeReviewItems.length

  const mappingSuggestion = useMemo(
    () => getAccountMappingSuggestion(
      accounts,
      accountMappings,
      mappingSource,
      mappingSourceLabel,
    ),
    [accounts, accountMappings, mappingSource, mappingSourceLabel],
  )
  const currentSourceMapping = accountMappings.find((mapping) => mapping.source_app === mappingSource)
  const mappingAlreadySaved = Boolean(
    currentSourceMapping && currentSourceMapping.account_id === mappingAccountId,
  )

  useEffect(() => {
    if (mappingSelectionTouched) return
    setMappingAccountId(mappingSuggestion.accountId || '')
  }, [mappingSuggestion, mappingSelectionTouched])

  const loadCaptures = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    setError('')

    try {
      if (isNative) {
        const localState = await getLocalCaptureState()
        const authorizationState = await getBankAppAuthorizationState()
        setBankApps(Array.isArray(authorizationState.apps) ? authorizationState.apps : [])
        setAuthorizedBankPackages(Array.isArray(authorizationState.authorizedPackages) ? authorizationState.authorizedPackages : [])
      } else {
        setBankApps([])
        setAuthorizedBankPackages([])
      }

      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!authData?.user) throw new Error('Inicia sesión para consultar las compras pendientes.')

      const [eventsResult, incomeResult, accountsResult, categoriesResult, incomeCategoriesResult, mappingsResult] = await Promise.all([
        supabase
          .from('notification_capture_events')
          .select('id, source_app, source_label, pair_key, notification_title, parsed_merchant, parsed_amount, currency_code, category_id, category_suggestion, account_label, account_id, payment_channel, occurred_at, status')
          .in('status', ['paired', 'needs_review'])
          .order('occurred_at', { ascending: false })
          .limit(200),
        supabase
          .from('notification_income_candidates')
          .select('id, source_app, source_label, amount, currency_code, occurred_at, reason, status, account_id, matched_transaction_id, suggested_category, classification_confidence, classification_source')
          .eq('status', 'needs_review')
          .order('occurred_at', { ascending: false })
          .limit(100),
        supabase
          .from('accounts')
          .select('id, name, institution, currency_code, is_active')
          .eq('user_id', authData.user.id)
          .eq('is_active', true)
          .order('name', { ascending: true }),
        supabase
          .from('categories')
          .select('id, name')
          .eq('user_id', authData.user.id)
          .eq('is_active', true)
          .in('direction', ['expense', 'both'])
          .order('name', { ascending: true }),
        supabase
          .from('categories')
          .select('id, name')
          .eq('user_id', authData.user.id)
          .eq('is_active', true)
          .in('direction', ['income', 'both'])
          .order('name', { ascending: true }),
        supabase
          .from('account_notification_sources')
          .select('id, source_app, source_label, account_id, is_active')
          .eq('user_id', authData.user.id)
          .eq('is_active', true)
          .order('source_app', { ascending: true }),
      ])
      if (eventsResult.error) throw eventsResult.error
      if (incomeResult.error) throw incomeResult.error
      if (accountsResult.error) throw accountsResult.error
      if (categoriesResult.error) throw categoriesResult.error
      if (incomeCategoriesResult.error) throw incomeCategoriesResult.error
      if (mappingsResult.error) throw mappingsResult.error
      setRemoteEvents(Array.isArray(eventsResult.data) ? eventsResult.data : [])
      setIncomeReviewItems(Array.isArray(incomeResult.data) ? incomeResult.data : [])
      setAccounts((accountsResult.data || []).filter((account) => String(account.currency_code || 'EUR').trim().toUpperCase() === 'EUR'))
      setAccountMappings(mappingsResult.data || [])
      setCategories(categoriesResult.data || [])
      const savedIncomeCategories = incomeCategoriesResult.data || []
      const incomeCategoryNames = new Set(savedIncomeCategories.map((category) => category.name.trim().toLocaleLowerCase('es')))
      setIncomeCategories([
        ...savedIncomeCategories,
        ...DEFAULT_INCOME_CATEGORIES
          .filter((name) => !incomeCategoryNames.has(name.trim().toLocaleLowerCase('es')))
          .map((name) => ({ id: null, name })),
      ].sort((a, b) => a.name.localeCompare(b.name, 'es')))
    } catch (loadError) {
      setError(loadError?.message || 'No se pudieron consultar las capturas.')
    } finally {
      setLoading(false)
    }
  }, [isNative])

  useEffect(() => {
    let active = true
    let listenerHandle = null
    const refresh = () => {
      if (active) void loadCaptures(false)
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh()
    }

    void loadCaptures()
    if (isNative) {
      listenForCaptureChanges(refresh)
        .then((handle) => {
          if (active) listenerHandle = handle
          else handle.remove()
        })
        .catch(() => {})
    }

    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      listenerHandle?.remove()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isNative, loadCaptures])

  const persistAccountMapping = useCallback(async ({
    sourceApp = mappingSource,
    accountId = mappingAccountId,
    automatic = false,
    selectionChange = false,
  } = {}) => {
    const account = accounts.find((item) => item.id === accountId)
    if (!account) {
      setError('Selecciona una cuenta activa para vincular con la aplicación bancaria.')
      setMappingFeedback('')
      return false
    }

    const existingMapping = accountMappings.find((item) =>
      item.source_app === sourceApp &&
      item.account_id === accountId &&
      item.is_active !== false
    )
    if (existingMapping) {
      setError('')
      setMappingFeedback(`Vinculada con tu cuenta ${account.name}.`)
      return true
    }

    setSavingMapping(true)
    setError('')
    setMappingFeedback('Guardando la vinculación…')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')

      const { data: savedMapping, error: saveError } = await supabase
        .from('account_notification_sources')
        .upsert({
          user_id: authData.user.id,
          source_app: sourceApp,
          source_label: sourceLabelMap[sourceApp] || getBankSourceLabel(sourceApp, SOURCE_LABELS),
          account_id: accountId,
          is_active: true,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,source_app' })
        .select('id, source_app, source_label, account_id, is_active')
        .single()
      if (saveError) throw saveError

      setAccountMappings((current) => [
        ...current.filter((item) => item.source_app !== sourceApp),
        savedMapping,
      ])
      setMappingFeedback(automatic
        ? `Vinculada automáticamente con tu cuenta ${account.name}.`
        : selectionChange
          ? `Cambio guardado automáticamente: ${account.name}.`
          : `Vinculación guardada: ${account.name}.`)
      setNotice('')
      return true
    } catch (mappingError) {
      setMappingFeedback('No se pudo guardar automáticamente. Puedes reintentarlo con el botón.')
      setError(mappingError?.message || 'No se pudo guardar la vinculación bancaria.')
      return false
    } finally {
      setSavingMapping(false)
    }
  }, [accounts, accountMappings, mappingAccountId, mappingSource, sourceLabelMap])

  const saveAccountMapping = () => persistAccountMapping({
    sourceApp: mappingSource,
    accountId: mappingAccountId,
    automatic: false,
  })

  useEffect(() => {
    if (mappingSelectionTouched || mappingSuggestion.reason !== 'matching' || !mappingSuggestion.accountId) return

    const suggestedAccount = accounts.find((account) => account.id === mappingSuggestion.accountId)
    const sourceLabel = mappingSourceLabel
    if (!isExactAccountNameMatch(suggestedAccount, sourceLabel)) return
    if (mappingAccountId !== mappingSuggestion.accountId || mappingAlreadySaved) return

    const attemptKey = `${mappingSource}:${mappingSuggestion.accountId}`
    if (autoSaveAttemptRef.current === attemptKey) return
    autoSaveAttemptRef.current = attemptKey

    void persistAccountMapping({
      sourceApp: mappingSource,
      accountId: mappingSuggestion.accountId,
      automatic: true,
    })
  }, [
    accounts,
    mappingAccountId,
    mappingAlreadySaved,
    mappingSelectionTouched,
    mappingSource,
    mappingSourceLabel,
    mappingSuggestion,
    persistAccountMapping,
  ])

  const deactivateAccountMapping = async (mappingId) => {
    setSavingMapping(true)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const { error: updateError } = await supabase
        .from('account_notification_sources')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', mappingId)
        .eq('user_id', authData.user.id)
      if (updateError) throw updateError
      setNotice('Vinculación desactivada. No se borró el historial de compras.')
      await loadCaptures(false)
    } catch (mappingError) {
      setError(mappingError?.message || 'No se pudo desactivar la vinculación.')
    } finally {
      setSavingMapping(false)
    }
  }

  const registerPendingPurchase = async (item) => {
    const accountId = accountSelections[item.id] || item.accountId || ''
    const categoryId = categorySelections[item.id] || categories.find((category) =>
      item.categorySuggestion && category.name.trim().toLocaleLowerCase('es') === item.categorySuggestion.trim().toLocaleLowerCase('es')
    )?.id || ''

    if (!accountId || !accounts.some((account) => account.id === accountId)) {
      setError('Selecciona la cuenta donde se realizó el cargo.')
      return
    }
    if (!categoryId || !categories.some((category) => category.id === categoryId)) {
      setError('Selecciona una categoría para registrar el gasto.')
      return
    }

    setSavingReviewId(item.id)
    setError('')
    setNotice('')
    setPendingFixedLink(null)
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const userId = authData.user.id
      // The review group id is the same pair_key used by the sync function.
      // This avoids a second transaction if the bank alert arrives after manual review.
      const idempotencyKey = item.id || item.eventIds?.[0]
      if (!idempotencyKey) throw new Error('No se encontró el identificador de esta compra.')

      const occurredOn = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(item.occurredAt))

      const { data: existing, error: existingError } = await supabase
        .from('transactions')
        .select('id, account_id, category_id, amount, occurred_on, description')
        .eq('user_id', userId)
        .eq('idempotency_key', idempotencyKey)
        .eq('kind', 'expense')
        .maybeSingle()
      if (existingError) throw existingError

      let transaction = existing
      if (!transaction?.id) {
        const { data: inserted, error: insertError } = await supabase
          .from('transactions')
          .insert({
            user_id: userId,
            account_id: accountId,
            category_id: categoryId,
            kind: 'expense',
            status: 'posted',
            amount: Math.round((item.amount + Number.EPSILON) * 100) / 100,
            occurred_on: occurredOn,
            description: item.merchant,
            payment_method: 'Tarjeta',
            idempotency_key: idempotencyKey,
          })
          .select('id, account_id, category_id, amount, occurred_on, description')
          .single()
        if (insertError) throw insertError
        transaction = inserted
      }

      const recordedAccountId = transaction.account_id || accountId
      const recordedCategoryId = transaction.category_id || categoryId
      const { error: updateError } = await supabase
        .from('notification_capture_events')
        .update({
          status: 'posted',
          matched_transaction_id: transaction.id,
          account_label: accounts.find((account) => account.id === recordedAccountId)?.name || null,
          account_id: recordedAccountId,
          category_id: recordedCategoryId,
        })
        .eq('user_id', userId)
        .in('id', item.eventIds)
      if (updateError) throw updateError

      let linkedPayment = null
      let suggestions = []
      try {
        const { data: fixedPayments, error: fixedPaymentsError } = await supabase
          .from('fixed_payments')
          .select('id, name, amount, next_due_on, account_id, category_id, status, fixed_payment_records(period_key)')
          .eq('user_id', userId)
          .eq('status', 'active')
        if (fixedPaymentsError) throw fixedPaymentsError

        const match = findFixedPaymentReconciliation({
          id: transaction.id,
          amount: Number(transaction.amount ?? item.amount),
          occurredOn: transaction.occurred_on || occurredOn,
          accountId: recordedAccountId,
          categoryId: recordedCategoryId,
          description: transaction.description || item.merchant,
        }, fixedPayments || [])

        if (match.automaticMatch) {
          const { error: linkError } = await supabase.rpc('link_existing_fixed_payment', {
            p_fixed_payment_id: match.automaticMatch.paymentId,
            p_transaction_id: transaction.id,
            p_period_key: match.automaticMatch.periodKey,
          })
          if (linkError) throw linkError
          linkedPayment = match.automaticMatch
        } else {
          suggestions = match.suggestions
        }
      } catch (reconciliationError) {
        console.warn('No se pudo conciliar automáticamente el pago fijo:', reconciliationError?.message || reconciliationError)
        setError('El gasto quedó registrado, pero no se pudo comprobar su relación con los pagos fijos. Puedes revisarlo en el calendario.')
      }

      const accountName = accounts.find((account) => account.id === recordedAccountId)?.name || 'la cuenta seleccionada'
      if (linkedPayment) {
        setNotice(`Gasto de ${formatAmount(item.amount, item.currencyCode)} registrado en ${accountName} y vinculado a «${linkedPayment.name}». No se ha creado un segundo movimiento.`)
      } else {
        setNotice(`Gasto de ${formatAmount(item.amount, item.currencyCode)} registrado en ${accountName}.`)
        if (suggestions.length > 0) {
          setPendingFixedLink({
            transactionId: transaction.id,
            occurredOn: transaction.occurred_on || occurredOn,
            amount: Number(transaction.amount ?? item.amount),
            description: transaction.description || item.merchant,
            accountName,
            candidates: suggestions,
          })
        }
      }
      await loadCaptures(false)
    } catch (saveError) {
      setError(saveError?.message || 'No se pudo registrar esta compra.')
    } finally {
      setSavingReviewId(null)
    }
  }

  const linkExistingFixedPayment = async (candidate) => {
    if (!pendingFixedLink?.transactionId || !candidate?.paymentId) return
    setSavingFixedLinkId(candidate.paymentId)
    setError('')
    try {
      const { data, error: linkError } = await supabase.rpc('link_existing_fixed_payment', {
        p_fixed_payment_id: candidate.paymentId,
        p_transaction_id: pendingFixedLink.transactionId,
        p_period_key: candidate.periodKey,
      })
      if (linkError) throw linkError
      setPendingFixedLink(null)
      setNotice(data?.alreadyRecorded
        ? `El gasto ya estaba vinculado a «${candidate.name}». No se ha duplicado.`
        : `Gasto vinculado a «${candidate.name}». El calendario ya lo mostrará como pagado, sin crear otro movimiento.`)
    } catch (linkError) {
      setError(linkError?.message || 'No se pudo vincular el gasto al pago fijo.')
    } finally {
      setSavingFixedLinkId(null)
    }
  }

  const registerPendingIncome = async (item) => {
    const accountId = incomeAccountSelections[item.id] || item.account_id || accountMappings.find((mapping) => mapping.source_app === item.source_app)?.account_id || ''
    const categoryName = incomeCategorySelections[item.id] || (incomeCategories.some((category) => category.name === item.suggested_category) ? item.suggested_category : '')
    if (!Number.isFinite(Number(item.amount)) || Number(item.amount) <= 0) {
      setError('Este aviso no contiene un importe inequívoco. No se puede registrar hasta disponer de una cantidad confirmada.')
      return
    }
    if (!accountId || !accounts.some((account) => account.id === accountId)) {
      setError('Selecciona la cuenta donde recibiste el ingreso.')
      return
    }
    if (!categoryName || !incomeCategories.some((category) => category.name === categoryName)) {
      setError('Selecciona una categoría de ingreso.')
      return
    }

    setSavingReviewId(item.id)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const userId = authData.user.id
      let selectedCategory = incomeCategories.find((category) => category.name === categoryName && category.id)
      if (!selectedCategory?.id) {
        const { data: existingCategory, error: categoryLookupError } = await supabase
          .from('categories')
          .select('id, name, direction')
          .eq('user_id', userId)
          .eq('name', categoryName)
          .maybeSingle()
        if (categoryLookupError) throw categoryLookupError
        selectedCategory = existingCategory
        if (selectedCategory?.id && !['income', 'both'].includes(selectedCategory.direction)) {
          const { error: directionError } = await supabase
            .from('categories')
            .update({ direction: 'both' })
            .eq('user_id', userId)
            .eq('id', selectedCategory.id)
          if (directionError) throw directionError
        }
      }
      if (!selectedCategory?.id) {
        const { data: createdCategory, error: createCategoryError } = await supabase
          .from('categories')
          .insert({ user_id: userId, name: categoryName, direction: 'income' })
          .select('id, name')
          .single()
        if (createCategoryError) {
          if (createCategoryError.code !== '23505') throw createCategoryError
          const { data: retryCategory, error: retryError } = await supabase
            .from('categories')
            .select('id, name')
            .eq('user_id', userId)
            .eq('name', categoryName)
            .single()
          if (retryError) throw retryError
          selectedCategory = retryCategory
        } else {
          selectedCategory = createdCategory
        }
      }
      const categoryId = selectedCategory.id
      const idempotencyKey = `income-notification:${item.id}`
      const { data: existing, error: existingError } = await supabase
        .from('transactions')
        .select('id')
        .eq('user_id', userId)
        .eq('idempotency_key', idempotencyKey)
        .eq('kind', 'income')
        .maybeSingle()
      if (existingError) throw existingError
      let transaction = existing
      if (!transaction?.id) {
        const occurredOn = new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Europe/Madrid',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(item.occurred_at))
        const { data: inserted, error: insertError } = await supabase
          .from('transactions')
          .insert({
            user_id: userId,
            account_id: accountId,
            category_id: categoryId,
            kind: 'income',
            status: 'posted',
            amount: Math.round((Number(item.amount) + Number.EPSILON) * 100) / 100,
            occurred_on: occurredOn,
            description: 'Ingreso detectado · ' + item.source_label,
            counterparty: item.source_label,
            notes: item.reason,
            payment_method: 'Transferencia / abono',
            idempotency_key: idempotencyKey,
          })
          .select('id')
          .single()
        if (insertError) throw insertError
        transaction = inserted
      }
      const { error: updateError } = await supabase
        .from('notification_income_candidates')
        .update({ status: 'posted', matched_transaction_id: transaction.id, account_id: accountId })
        .eq('user_id', userId)
        .eq('id', item.id)
      if (updateError) throw updateError
      setNotice(`Ingreso de ${formatAmount(item.amount, item.currency_code)} registrado en ${accounts.find((account) => account.id === accountId)?.name || 'la cuenta seleccionada'}.`)
      await loadCaptures(false)
    } catch (saveError) {
      setError(saveError?.message || 'No se pudo registrar este ingreso.')
    } finally {
      setSavingReviewId(null)
    }
  }

  const ignorePendingIncome = async (item) => {
    setSavingReviewId(item.id)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const { error: updateError } = await supabase
        .from('notification_income_candidates')
        .update({ status: 'ignored' })
        .eq('user_id', authData.user.id)
        .eq('id', item.id)
      if (updateError) throw updateError
      setNotice('Posible ingreso descartado. No se creó ningún movimiento.')
      await loadCaptures(false)
    } catch (ignoreError) {
      setError(ignoreError?.message || 'No se pudo descartar el posible ingreso.')
    } finally {
      setSavingReviewId(null)
    }
  }

  const ignorePendingPurchase = async (item) => {
    setSavingReviewId(item.id)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const { error: updateError } = await supabase
        .from('notification_capture_events')
        .update({ status: 'ignored' })
        .eq('user_id', authData.user.id)
        .in('id', item.eventIds)
      if (updateError) throw updateError
      setNotice('Compra descartada de la bandeja de revisión.')
      await loadCaptures(false)
    } catch (ignoreError) {
      setError(ignoreError?.message || 'No se pudo descartar la compra.')
    } finally {
      setSavingReviewId(null)
    }
  }

  if (mode === 'settings') {
    return (
      <section className="mx-auto max-w-4xl space-y-5">
        <header>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">AJUSTES / APLICACIONES BANCARIAS</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Configuración bancaria</h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">Administra las aplicaciones que pueden enviar avisos y vincúlalas con tus cuentas.</p>
        </header>
        {error && <p role="alert" className="rounded-xl border border-rose-800/60 bg-rose-950/30 p-3 text-sm text-rose-200">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-3 text-sm text-emerald-200">{notice}</p>}

      {pendingFixedLink && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4 sm:p-5" aria-label="Vincular gasto a un pago fijo">
          <div className="flex items-start gap-3">
            <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-white">¿Este gasto corresponde a un pago fijo?</h2>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                El gasto ya está registrado. Puedes enlazarlo con un vencimiento sin crear otro movimiento.
              </p>
              <p className="mt-2 text-xs font-medium text-slate-300">
                {pendingFixedLink.description} · {formatAmount(pendingFixedLink.amount)} · {pendingFixedLink.accountName}
              </p>
              <div className="mt-3 space-y-2">
                {pendingFixedLink.candidates.map((candidate) => (
                  <div key={candidate.paymentId} className="flex flex-col gap-2 rounded-xl border border-slate-700/80 bg-slate-950/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">{candidate.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatAmount(candidate.amount)} · vencimiento {formatDate(candidate.periodKey)}
                        {candidate.amountDifference > 0 ? ` · diferencia ${formatAmount(candidate.amountDifference)}` : ''}
                      </p>
                      {candidate.accountMismatch && (
                        <p className="mt-1 text-[11px] text-amber-300">La cuenta del pago fijo es distinta; confirma que este movimiento corresponde a ese pago.</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => linkExistingFixedPayment(candidate)}
                      disabled={savingFixedLinkId === candidate.paymentId}
                      className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      {savingFixedLinkId === candidate.paymentId ? 'Vinculando…' : 'Vincular sin duplicar'}
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingFixedLink(null)}
                className="mt-3 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Ahora no
              </button>
            </div>
          </div>
        </section>
      )}
      {isNative ? (
        <>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-start gap-3">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">Aplicaciones autorizadas</h2>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">{authorizedBankPackages.length} autorizadas</span>
              </div>
              <p className="mt-1 text-xs text-slate-400">Elige qué aplicaciones bancarias puede analizar Finanzas.</p>
              <input type="search" value={bankAppsFilter} onChange={(event) => setBankAppsFilter(event.target.value)} placeholder="Buscar aplicación instalada…" className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500" />
              <div className="mt-3 rounded-lg border border-sky-900/60 bg-sky-950/20 p-3">
                <p className="text-xs font-semibold text-sky-200">{bankApps.filter((app) => suggestFinancialApp(app, financialAppsCatalog)).length} aplicaciones financieras reconocidas</p>
                <p className="mt-1 text-[10px] text-slate-400">{catalogStatus === 'online' ? 'Catálogo actualizado.' : 'Catálogo local; se actualizará al conectar.'} Tu lista de aplicaciones permanece en este móvil.</p>
              </div>
              <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto">
                {[...bankApps].filter((app) => {
                  const recognized = suggestFinancialApp(app, financialAppsCatalog)
                  const previouslyAuthorized = authorizedBankPackages.includes(app.packageName)
                  return (recognized || previouslyAuthorized) &&
                    (app.label + " " + app.packageName).toLocaleLowerCase("es").includes(bankAppsFilter.toLocaleLowerCase("es"))
                }).sort((a, b) => Number(Boolean(suggestFinancialApp(b, financialAppsCatalog))) - Number(Boolean(suggestFinancialApp(a, financialAppsCatalog))) || a.label.localeCompare(b.label, "es")).map((app) => {
                  const suggestion = suggestFinancialApp(app, financialAppsCatalog)
                  return (
                    <label key={app.packageName} className={"flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 " + (suggestion ? "border-sky-900/70 bg-sky-950/20" : "border-slate-800 bg-slate-950/60")}>
                      <span className="flex min-w-0 items-center gap-3">
                        {app.iconDataUrl ? <img src={app.iconDataUrl} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-xl bg-slate-800 object-contain p-0.5" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-400"><Smartphone className="h-5 w-5" /></span>}
                        <span className="min-w-0"><span className="block truncate text-sm font-medium text-white">{app.label}</span><span className="block truncate text-[10px] text-slate-500">{app.packageName}</span>{suggestion ? <span className="mt-1 inline-flex rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-200">{suggestion.type} · catálogo</span> : authorizedBankPackages.includes(app.packageName) ? <span className="mt-1 inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-200">Autorizada · fuera del catálogo</span> : null}</span>
                      </span>
                      <input type="checkbox" checked={authorizedBankPackages.includes(app.packageName)} onChange={(event) => setAuthorizedBankPackages((current) => event.target.checked ? [...new Set([...current, app.packageName])] : current.filter((item) => item !== app.packageName))} className="h-4 w-4 shrink-0 accent-sky-500" />
                    </label>
                  )
                })}
                {bankApps.length === 0 && <p className="py-4 text-center text-xs text-slate-500">No se encontraron aplicaciones visibles con icono de inicio.</p>}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-400">La selección se guarda cifrada en este móvil.</span>
                <button type="button" disabled={savingBankApps} onClick={async () => { setSavingBankApps(true); setError(""); try { const saved = await saveBankAppAuthorizations(authorizedBankPackages); setAuthorizedBankPackages(saved.authorizedPackages || authorizedBankPackages); setNotice("Aplicaciones autorizadas guardadas en este móvil."); } catch (saveError) { setError(saveError?.message || "No se pudieron guardar las autorizaciones."); } finally { setSavingBankApps(false); } }} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50">{savingBankApps ? "Guardando…" : "Guardar autorizaciones"}</button>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Android solo muestra aquí las aplicaciones visibles para esta app, normalmente las que tienen un icono de inicio. Algunas aplicaciones ocultas por el sistema pueden no aparecer.</p>
            </div>
          </div>
        </div>
        </>
      ) : null}

      <div className="flex items-start gap-3">
          <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          <div>
            <h2 className="text-base font-semibold text-white">Vincular aplicaciones con tus cuentas</h2>
            <p className="mt-1 text-xs text-slate-400">Asigna cada aplicación a la cuenta donde recibes sus movimientos.</p>
          </div>
        </div>
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center gap-3"><Link2 className="h-5 w-5 text-emerald-300" /><div><h2 className="text-base font-semibold text-white">Vincular aplicaciones con tus cuentas</h2><p className="mt-1 text-xs text-slate-400">Asigna cada aplicación a la cuenta donde recibes sus movimientos.</p></div></div>
        

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-300">Aplicación del banco
            <FinanceSelect
              value={mappingSource}
              onChange={(event) => {
                autoSaveAttemptRef.current = ''
                setMappingSelectionTouched(false)
                setMappingFeedback('')
                setMappingSource(event.target.value)
              }}
              disabled={savingMapping}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
            >
              {availableBankSources.map((sourceApp) => (
                <option key={sourceApp} value={sourceApp}>
                  {getBankSourceLabel(sourceApp, sourceLabelMap)}
                </option>
              ))}
            </FinanceSelect>
          </label>
          <div>
            <span className="text-xs font-medium text-slate-300">Cuenta que recibe el cargo</span>
            {accounts.length === 0 ? (
              <div className="mt-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-400">
                Crea primero una cuenta activa en Finanzas.
              </div>
            ) : accounts.length === 1 ? (
              <div className="mt-1.5 rounded-lg border border-emerald-700/50 bg-emerald-950/20 px-3 py-2.5" aria-live="polite">
                <p className="text-sm font-medium text-white">
                  {getAccountOptionLabel(accounts[0], mappingSourceLabel)}
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-300">
                  Única cuenta activa: se selecciona automáticamente.
                </p>
              </div>
            ) : (
              <FinanceSelect
                value={mappingAccountId}
                onChange={(event) => {
                  const accountId = event.target.value
                  autoSaveAttemptRef.current = ''
                  setMappingSelectionTouched(true)
                  setMappingAccountId(accountId)
                  setMappingFeedback('')
                  if (accountId) {
                    void persistAccountMapping({
                      sourceApp: mappingSource,
                      accountId,
                      automatic: false,
                      selectionChange: true,
                    })
                  }
                }}
                disabled={savingMapping}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
              >
                <option value="">Selecciona una cuenta</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {getAccountOptionLabel(account, mappingSourceLabel)}
                  </option>
                ))}
              </FinanceSelect>
            )}
            {mappingSuggestion.reason === 'matching' &&
              mappingAccountId === mappingSuggestion.accountId && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-300">
                  Hemos preseleccionado esta cuenta porque su nombre o banco coincide con {mappingSourceLabel}. Puedes cambiarla.
                </p>
              )}
            {mappingSuggestion.reason === 'existing' && !mappingFeedback && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                Esta aplicación ya está vinculada a la cuenta seleccionada.
              </p>
            )}
            {mappingFeedback && (
              <p
                role="status"
                aria-live="polite"
                className={`mt-1.5 text-[11px] leading-relaxed ${mappingFeedback.startsWith('No se pudo') ? 'text-amber-300' : 'text-emerald-300'}`}
              >
                {savingMapping && <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />}
                {mappingFeedback}
              </p>
            )}
          </div>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
          La vinculación se guarda automáticamente al seleccionar una cuenta. Los movimientos que no puedan asignarse con seguridad quedarán pendientes de revisión.
        </p>
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={saveAccountMapping}
            disabled={savingMapping || accounts.length === 0 || !mappingAccountId || mappingAlreadySaved}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {savingMapping ? <Loader2 className="h-4 w-4 animate-spin" /> : mappingAlreadySaved ? <CheckCircle2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {mappingAlreadySaved ? 'Vinculación guardada' : currentSourceMapping ? 'Actualizar vinculación' : 'Guardar vinculación'}
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {accountMappings.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-400">
              Todavía no has vinculado ninguna aplicación bancaria. Sin esta configuración, las compras quedarán para revisión manual.
            </p>
          ) : accountMappings.map((mapping) => {
            const account = accounts.find((item) => item.id === mapping.account_id)
            return (
              <div key={mapping.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">
                    {getBankSourceLabel(mapping.source_app, sourceLabelMap)}
                     · Cuenta automática
                  </p>
                  <p className="text-xs text-slate-400">{account?.name || 'Cuenta no disponible'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deactivateAccountMapping(mapping.id)}
                  disabled={savingMapping}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Desvincular
                </button>
              </div>
            )
          })}
        </div>
      </div>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Centro de revisión</p>
          <h1 className="mt-2 text-2xl font-bold text-white">Movimientos pendientes</h1>
          <p className="mt-1 text-sm text-slate-400">Revisa y confirma los ingresos y gastos que necesitan tu aprobación.</p>
          <span className="mt-2 inline-flex rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300">{pendingMovementCount} pendientes</span>
        </div>
        <button
          type="button"
          onClick={() => loadCaptures()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />
          Actualizar
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-800/60 bg-rose-950/30 p-3 text-sm text-rose-200">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-800/60 bg-emerald-950/30 p-3 text-sm text-emerald-200">{notice}</p>}



      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Gastos pendientes</h2>
            <p className="mt-1 text-xs text-slate-400">Confirma los cargos antes de registrarlos.</p>
          </div>
          <span className="rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300">
            {reviewItems.length} pendientes
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" /> Consultando capturas…
          </div>
        ) : reviewItems.length === 0 ? (
          <div className="py-12 text-center">
            <Smartphone className="mx-auto h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm text-slate-300">No hay gastos pendientes de revisión.</p>
            <p className="mt-1 text-xs text-slate-500">Los cargos que necesitan confirmación aparecerán aquí.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {reviewItems.map((item) => (
              <article key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-white">{item.merchant}</h3>
                    <p className="mt-1 text-xs text-slate-500">{formatDate(item.occurredAt)}</p>
                  </div>
                  <span className={'rounded-full px-2.5 py-1 text-[11px] font-semibold ' + (item.isPaired ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300')}>
                    {item.isPaired ? 'Avisos unidos' : 'Pendiente de revisión'}
                  </span>
                </div>
                <p className="mt-3 text-2xl font-bold text-emerald-300">{formatAmount(item.amount, item.currencyCode)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {item.sources.map((source) => (
                    <span key={source} className="rounded-md bg-slate-800 px-2 py-1 text-[11px] text-slate-300">
                      {sourceLabelMap[source] || getBankSourceLabel(source, sourceLabelMap)}
                    </span>
                  ))}
                  {item.categorySuggestion && (
                    <span className="rounded-md bg-sky-500/10 px-2 py-1 text-[11px] text-sky-300">
                      Sugerencia: {item.categorySuggestion}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {item.accountLabel || 'Origen detectado automáticamente'}
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-medium text-slate-300">Cuenta del cargo
                    <FinanceSelect
                      value={accountSelections[item.id] ?? item.accountId ?? ''}
                      onChange={(event) => setAccountSelections((current) => ({ ...current, [item.id]: event.target.value }))}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
                    >
                      <option value="">Selecciona una cuenta</option>
                      {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                    </FinanceSelect>
                  </label>
                  <label className="text-xs font-medium text-slate-300">Categoría del gasto
                    <FinanceSelect
                      value={categorySelections[item.id] ?? categories.find((category) => item.categorySuggestion && category.name.trim().toLocaleLowerCase('es') === item.categorySuggestion.trim().toLocaleLowerCase('es'))?.id ?? ''}
                      onChange={(event) => setCategorySelections((current) => ({ ...current, [item.id]: event.target.value }))}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
                    >
                      <option value="">Selecciona una categoría</option>
                      {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </FinanceSelect>
                  </label>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => ignorePendingPurchase(item)} disabled={savingReviewId === item.id} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-50">Descartar</button>
                  <button type="button" onClick={() => registerPendingPurchase(item)} disabled={savingReviewId === item.id || accounts.length === 0 || categories.length === 0} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">{savingReviewId === item.id ? 'Guardando…' : 'Registrar gasto'}</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Ingresos pendientes</h2>
            <p className="mt-1 text-xs text-slate-400">Confirma los abonos antes de registrarlos.</p>
          </div>
          <span className="rounded-full bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300">{incomeReviewItems.length} pendientes</span>
        </div>
        {incomeReviewItems.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No hay ingresos pendientes de revisión.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {incomeReviewItems.map((item) => (
              <article key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-white">{item.source_label} · Posible ingreso</h3>
                    <p className="mt-1 text-xs text-slate-500">{formatDate(item.occurred_at)}</p>
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">Confirmación manual</span>
                </div>
                <p className="mt-3 text-2xl font-bold text-sky-300">{item.amount == null ? 'Importe no identificado' : formatAmount(item.amount, item.currency_code)}</p>
                <p className="mt-2 text-xs text-slate-400">{item.reason}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-medium text-slate-300">Cuenta donde recibiste el dinero
                    <FinanceSelect value={incomeAccountSelections[item.id] ?? item.account_id ?? accountMappings.find((mapping) => mapping.source_app === item.source_app)?.account_id ?? ''} onChange={(event) => setIncomeAccountSelections((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white">
                      <option value="">Selecciona una cuenta</option>
                      {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                    </FinanceSelect>
                  </label>
                  <label className="text-xs font-medium text-slate-300">Categoría del ingreso
                    <FinanceSelect value={incomeCategorySelections[item.id] || (incomeCategories.some((category) => category.name === item.suggested_category) ? item.suggested_category : '')} onChange={(event) => setIncomeCategorySelections((current) => ({ ...current, [item.id]: event.target.value }))} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white">
                      <option value="">Selecciona una categoría</option>
                      {incomeCategories.map((category) => <option key={category.name} value={category.name}>{category.name}</option>)}
                    </FinanceSelect>
                  </label>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => ignorePendingIncome(item)} disabled={savingReviewId === item.id} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-50">Descartar</button>
                  <button type="button" onClick={() => registerPendingIncome(item)} disabled={savingReviewId === item.id || item.amount == null || accounts.length === 0 || incomeCategories.length === 0} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50">{savingReviewId === item.id ? 'Guardando…' : 'Confirmar y registrar ingreso'}</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          <div>
            <h2 className="text-sm font-semibold text-white">Privacidad y seguridad</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Solo se sincronizan el nombre de la aplicación emisora, comercio, importe, fecha y categoría sugerida.
              No se envía el texto completo del aviso ni se solicitan o almacenan datos de tarjetas bancarias.
              Finanzas usa tu vinculación de app a cuenta y empareja Wallet por importe, comercio y hora para evitar duplicados.
              Los casos ambiguos quedan pendientes de revisión. Todo se guarda bajo tu sesión y RLS.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
