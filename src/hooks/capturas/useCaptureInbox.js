import {
  groupRemoteEvents,
  resolveDetectedAccountId,
} from '@/lib/capture-review-utils'
import {
  expectedPaymentItems,
  loadExpectedObligations,
  matchExpectedPayments,
} from '@/lib/expected-payments'
import { useDismissedIds } from '@/hooks/useDismissedIds'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  isFinanzasAndroid,
  listenForCaptureChanges,
} from '@/lib/native-captures'
import { supabase } from '@/lib/supabase'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { selectWithOptionalColumns } from '@/lib/optional-columns'

/** Estado de la bandeja de capturas: carga eventos, cuentas y categorías y se refresca al volver a la app. */
export function useCaptureInbox() {
  const isNative = isFinanzasAndroid()
  const [remoteEvents, setRemoteEvents] = useState([])
  const [incomeReviewItems, setIncomeReviewItems] = useState([])
  const [accounts, setAccounts] = useState([])
  const [accountMappings, setAccountMappings] = useState([])
  const [categories, setCategories] = useState([])
  const [incomeCategories, setIncomeCategories] = useState([])
  const [accountSelections, setAccountSelections] = useState({})
  const [categorySelections, setCategorySelections] = useState({})
  const [amountSelections, setAmountSelections] = useState({})
  const [incomeAccountSelections, setIncomeAccountSelections] = useState({})
  const [incomeCategorySelections, setIncomeCategorySelections] = useState({})
  const [incomeAmountSelections, setIncomeAmountSelections] = useState({})
  const [savingReviewId, setSavingReviewId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingFixedLink, setPendingFixedLink] = useState(null)
  const [savingFixedLinkId, setSavingFixedLinkId] = useState(null)
  const [obligations, setObligations] = useState({
    fixedPayments: [],
    installments: [],
  })
  const [rejectedExpectedIds, rejectExpected] = useDismissedIds(
    'finanzas:pagos-esperados-no-son',
  )

  const sourceLabelMap = useMemo(() => {
    const labels = { bbva: 'BBVA', revolut: 'Revolut' }
    for (const mapping of accountMappings) {
      if (mapping.source_app && mapping.source_label)
        labels[mapping.source_app] = mapping.source_label
    }
    for (const event of remoteEvents) {
      if (event.source_app && event.source_label)
        labels[event.source_app] = event.source_label
    }
    for (const candidate of incomeReviewItems) {
      if (candidate.source_app && candidate.source_label)
        labels[candidate.source_app] = candidate.source_label
    }
    return labels
  }, [accountMappings, remoteEvents, incomeReviewItems])

  const reviewItems = useMemo(
    () => groupRemoteEvents(remoteEvents),
    [remoteEvents],
  )
  const pendingMovementCount = reviewItems.length + incomeReviewItems.length

  // Avisos que encajan con un pago fijo o una cuota que vence cerca. Los que
  // la persona marcó como «No es esto» vuelven a la lista normal.
  const expectedMatches = useMemo(() => {
    const items = expectedPaymentItems(
      reviewItems.filter((item) => !rejectedExpectedIds.includes(item.id)),
      (item) =>
        resolveDetectedAccountId({
          detectedAccountId: item.accountId,
          sources: item.sources,
          accountMappings,
          accounts,
        }),
    )
    return matchExpectedPayments(items, obligations)
  }, [reviewItems, rejectedExpectedIds, obligations, accountMappings, accounts])

  // Al registrar o descartar, la lista se recarga y el número baja: avisa a
  // los indicadores (Revisar, Inicio y la campana) para que se pongan al día.
  const previousCount = useRef(null)
  useEffect(() => {
    if (
      previousCount.current !== null &&
      previousCount.current !== pendingMovementCount
    ) {
      window.dispatchEvent(new Event('finanzas:pending-movements-changed'))
    }
    previousCount.current = pendingMovementCount
  }, [pendingMovementCount])

  const loadCaptures = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    setError('')

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError) throw authError
      if (!authData?.user)
        throw new Error('Inicia sesión para consultar las compras pendientes.')

      const [
        eventsResult,
        incomeResult,
        accountsResult,
        categoriesResult,
        incomeCategoriesResult,
        mappingsResult,
      ] = await Promise.all([
        selectWithOptionalColumns(
          (columns) =>
            supabase
              .from('notification_capture_events')
              .select(columns)
              .in('status', ['paired', 'needs_review'])
              .order('occurred_at', { ascending: false })
              .limit(200),
          'id, source_app, source_label, pair_key, notification_title, parsed_merchant, parsed_amount, suggested_amount, amount_source, amount_mismatch, currency_code, category_id, category_suggestion, account_label, account_id, payment_channel, occurred_at, status',
          ['own_transfer_hint'],
        ),
        selectWithOptionalColumns(
          (columns) =>
            supabase
              .from('notification_income_candidates')
              .select(columns)
              .eq('status', 'needs_review')
              .order('occurred_at', { ascending: false })
              .limit(100),
          'id, fingerprint, source_app, source_label, amount, suggested_amount, amount_source, amount_mismatch, currency_code, occurred_at, reason, status, account_id, matched_transaction_id, suggested_category, classification_confidence, classification_source',
          ['own_transfer_hint'],
        ),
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
      // Si no se pueden leer los pagos previstos, Revisar sigue funcionando
      // con todos los avisos como gastos normales.
      setObligations(
        await loadExpectedObligations(supabase).catch(() => ({
          fixedPayments: [],
          installments: [],
        })),
      )
      setRemoteEvents(Array.isArray(eventsResult.data) ? eventsResult.data : [])
      setIncomeReviewItems(
        Array.isArray(incomeResult.data) ? incomeResult.data : [],
      )
      setAccounts(
        (accountsResult.data || []).filter(
          (account) =>
            String(account.currency_code || 'EUR')
              .trim()
              .toUpperCase() === 'EUR',
        ),
      )
      setAccountMappings(mappingsResult.data || [])
      setCategories(categoriesResult.data || [])
      const savedIncomeCategories = incomeCategoriesResult.data || []
      const incomeCategoryNames = new Set(
        savedIncomeCategories.map((category) =>
          category.name.trim().toLocaleLowerCase('es'),
        ),
      )
      setIncomeCategories(
        [
          ...savedIncomeCategories,
          ...DEFAULT_INCOME_CATEGORIES.filter(
            (name) =>
              !incomeCategoryNames.has(name.trim().toLocaleLowerCase('es')),
          ).map((name) => ({ id: null, name })),
        ].sort((a, b) => a.name.localeCompare(b.name, 'es')),
      )
    } catch (loadError) {
      setError(loadError?.message || 'No se pudieron consultar las capturas.')
    } finally {
      setLoading(false)
    }
  }, [])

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
    window.addEventListener('finanzas:attention-refresh', refresh)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      listenerHandle?.remove()
      window.removeEventListener('focus', refresh)
      window.removeEventListener('finanzas:attention-refresh', refresh)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isNative, loadCaptures])

  return {
    expectedMatches,
    rejectExpected,
    remoteEvents,
    setRemoteEvents,
    incomeReviewItems,
    setIncomeReviewItems,
    accounts,
    setAccounts,
    accountMappings,
    setAccountMappings,
    categories,
    setCategories,
    incomeCategories,
    setIncomeCategories,
    accountSelections,
    setAccountSelections,
    categorySelections,
    setCategorySelections,
    amountSelections,
    setAmountSelections,
    incomeAccountSelections,
    setIncomeAccountSelections,
    incomeCategorySelections,
    setIncomeCategorySelections,
    incomeAmountSelections,
    setIncomeAmountSelections,
    savingReviewId,
    setSavingReviewId,
    loading,
    setLoading,
    error,
    setError,
    notice,
    setNotice,
    pendingFixedLink,
    setPendingFixedLink,
    savingFixedLinkId,
    setSavingFixedLinkId,
    isNative,
    sourceLabelMap,
    reviewItems,
    pendingMovementCount,
    loadCaptures,
  }
}
