import PendingMovementsReview from '@/components/notifications/PendingMovementsReview'
import { groupRemoteEvents } from '@/lib/capture-review-utils'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  isFinanzasAndroid,
  listenForCaptureChanges,
} from '@/lib/native-captures'
import { supabase } from '@/lib/supabase'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { findFixedPaymentReconciliation } from '@/lib/fixed-payment-reconciliation'
import BankAppAuthorizationSetup from '@/components/BankAppAuthorizationSetup'
import { parsePositiveIncomeAmount } from '@/lib/income-amount'
import {
  appendNote,
  isForeignCurrency,
  originalAmountNote,
  reviewAmountValue,
} from '@/lib/foreign-currency-review'
import { selectWithOptionalColumns } from '@/lib/optional-columns'
import { recordNotificationDecisionResolution } from '@/lib/notification-decision-audit'
import { reinforceMerchantRuleFromConfirmation } from '@/lib/merchant-rule-learning'

const formatAmount = (amount, currencyCode = 'EUR') =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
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

export default function CapturasAutomaticas({
  mode = 'review',
  onNavigate,
} = {}) {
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
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      listenerHandle?.remove()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isNative, loadCaptures])

  const registerPendingPurchase = async (item) => {
    const accountId = accountSelections[item.id] || item.accountId || ''
    const accountCurrency =
      accounts.find((account) => account.id === accountId)?.currency_code ||
      'EUR'
    const foreignCurrency = isForeignCurrency(
      item.currencyCode,
      accountCurrency,
    )
    const rawAmount = reviewAmountValue({
      selection: amountSelections[item.id],
      amount: item.amount,
      currencyCode: item.currencyCode,
      accountCurrency,
    })
    const amount = parsePositiveIncomeAmount(rawAmount)
    if (amount == null) {
      setError(
        foreignCurrency
          ? `Este pago está en ${item.currencyCode}. Escribe el importe en ${accountCurrency} que te cobró el banco.`
          : 'Introduce un importe mayor que 0 € para registrar este gasto.',
      )
      return
    }
    const categoryId =
      categorySelections[item.id] ||
      categories.find(
        (category) =>
          item.categorySuggestion &&
          category.name.trim().toLocaleLowerCase('es') ===
            item.categorySuggestion.trim().toLocaleLowerCase('es'),
      )?.id ||
      ''

    if (!accountId || !accounts.some((account) => account.id === accountId)) {
      setError('Selecciona la cuenta donde se realizó el cargo.')
      return
    }
    if (
      !categoryId ||
      !categories.some((category) => category.id === categoryId)
    ) {
      setError('Selecciona una categoría para registrar el gasto.')
      return
    }

    setSavingReviewId(item.id)
    setError('')
    setNotice('')
    setPendingFixedLink(null)
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user)
        throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const userId = authData.user.id
      // The review group id is the same pair_key used by the sync function.
      // This avoids a second transaction if the bank alert arrives after manual review.
      const idempotencyKey = item.id || item.eventIds?.[0]
      if (!idempotencyKey)
        throw new Error('No se encontró el identificador de esta compra.')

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
            amount,
            occurred_on: occurredOn,
            description: item.merchant,
            notes: originalAmountNote({
              amount: item.amount,
              currencyCode: item.currencyCode,
              accountCurrency,
            }),
            payment_method: 'Tarjeta',
            idempotency_key: idempotencyKey,
          })
          .select(
            'id, account_id, category_id, amount, occurred_on, description',
          )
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
          account_label:
            accounts.find((account) => account.id === recordedAccountId)
              ?.name || null,
          account_id: recordedAccountId,
          category_id: recordedCategoryId,
        })
        .eq('user_id', userId)
        .in('id', item.eventIds)
      if (updateError) throw updateError
      await recordNotificationDecisionResolution({
        supabase,
        userId,
        fingerprint: item.id,
        direction: 'expense',
        category:
          categories.find((category) => category.id === recordedCategoryId)
            ?.name || null,
      })
      await reinforceMerchantRuleFromConfirmation({
        supabase,
        merchant: item.merchant,
        categoryId: recordedCategoryId,
      })

      let linkedPayment = null
      let suggestions = []
      try {
        const { data: fixedPayments, error: fixedPaymentsError } =
          await supabase
            .from('fixed_payments')
            .select(
              'id, name, amount, next_due_on, account_id, category_id, status, fixed_payment_records(period_key)',
            )
            .eq('user_id', userId)
            .eq('status', 'active')
        if (fixedPaymentsError) throw fixedPaymentsError

        const match = findFixedPaymentReconciliation(
          {
            id: transaction.id,
            amount: Number(transaction.amount ?? amount),
            occurredOn: transaction.occurred_on || occurredOn,
            accountId: recordedAccountId,
            categoryId: recordedCategoryId,
            description: transaction.description || item.merchant,
          },
          fixedPayments || [],
        )

        if (match.automaticMatch) {
          const { error: linkError } = await supabase.rpc(
            'link_existing_fixed_payment',
            {
              p_fixed_payment_id: match.automaticMatch.paymentId,
              p_transaction_id: transaction.id,
              p_period_key: match.automaticMatch.periodKey,
            },
          )
          if (linkError) throw linkError
          linkedPayment = match.automaticMatch
        } else {
          suggestions = match.suggestions
        }
      } catch (reconciliationError) {
        console.warn(
          'No se pudo conciliar automáticamente el pago fijo:',
          reconciliationError?.message || reconciliationError,
        )
        setError(
          'El gasto quedó registrado, pero no se pudo comprobar su relación con los pagos fijos. Puedes revisarlo en el calendario.',
        )
      }

      const accountName =
        accounts.find((account) => account.id === recordedAccountId)?.name ||
        'la cuenta seleccionada'
      if (linkedPayment) {
        setNotice(
          `Gasto de ${foreignCurrency ? formatAmount(amount, accountCurrency) : formatAmount(item.amount, item.currencyCode)} registrado en ${accountName} y vinculado a «${linkedPayment.name}». No se ha creado un segundo movimiento.`,
        )
      } else {
        setNotice(
          `Gasto de ${foreignCurrency ? formatAmount(amount, accountCurrency) : formatAmount(item.amount, item.currencyCode)} registrado en ${accountName}.`,
        )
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
      const { data, error: linkError } = await supabase.rpc(
        'link_existing_fixed_payment',
        {
          p_fixed_payment_id: candidate.paymentId,
          p_transaction_id: pendingFixedLink.transactionId,
          p_period_key: candidate.periodKey,
        },
      )
      if (linkError) throw linkError
      setPendingFixedLink(null)
      setNotice(
        data?.alreadyRecorded
          ? `El gasto ya estaba vinculado a «${candidate.name}». No se ha duplicado.`
          : `Gasto vinculado a «${candidate.name}». El calendario ya lo mostrará como pagado, sin crear otro movimiento.`,
      )
    } catch (linkError) {
      setError(
        linkError?.message || 'No se pudo vincular el gasto al pago fijo.',
      )
    } finally {
      setSavingFixedLinkId(null)
    }
  }

  const registerPendingIncome = async (item) => {
    const accountId =
      incomeAccountSelections[item.id] ||
      item.account_id ||
      accountMappings.find((mapping) => mapping.source_app === item.source_app)
        ?.account_id ||
      ''
    const categoryName =
      incomeCategorySelections[item.id] ||
      (incomeCategories.some(
        (category) => category.name === item.suggested_category,
      )
        ? item.suggested_category
        : '')
    const accountCurrency =
      accounts.find((account) => account.id === accountId)?.currency_code ||
      'EUR'
    const foreignCurrency = isForeignCurrency(
      item.currency_code,
      accountCurrency,
    )
    const rawAmount = reviewAmountValue({
      selection: incomeAmountSelections[item.id],
      amount: item.amount,
      currencyCode: item.currency_code,
      accountCurrency,
    })
    const amount = parsePositiveIncomeAmount(rawAmount)
    if (amount == null) {
      setError(
        foreignCurrency
          ? `Este ingreso está en ${item.currency_code}. Escribe el importe en ${accountCurrency} que recibiste en el banco.`
          : 'Introduce un importe mayor que 0 € para registrar este ingreso.',
      )
      return
    }
    if (!accountId || !accounts.some((account) => account.id === accountId)) {
      setError('Selecciona la cuenta donde recibiste el ingreso.')
      return
    }
    if (
      !categoryName ||
      !incomeCategories.some((category) => category.name === categoryName)
    ) {
      setError('Selecciona una categoría de ingreso.')
      return
    }

    setSavingReviewId(item.id)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user)
        throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const userId = authData.user.id
      let selectedCategory = incomeCategories.find(
        (category) => category.name === categoryName && category.id,
      )
      if (!selectedCategory?.id) {
        const { data: existingCategory, error: categoryLookupError } =
          await supabase
            .from('categories')
            .select('id, name, direction')
            .eq('user_id', userId)
            .eq('name', categoryName)
            .maybeSingle()
        if (categoryLookupError) throw categoryLookupError
        selectedCategory = existingCategory
        if (
          selectedCategory?.id &&
          !['income', 'both'].includes(selectedCategory.direction)
        ) {
          const { error: directionError } = await supabase
            .from('categories')
            .update({ direction: 'both' })
            .eq('user_id', userId)
            .eq('id', selectedCategory.id)
          if (directionError) throw directionError
        }
      }
      if (!selectedCategory?.id) {
        const { data: createdCategory, error: createCategoryError } =
          await supabase
            .from('categories')
            .insert({
              user_id: userId,
              name: categoryName,
              direction: 'income',
            })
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
        .select('id, status')
        .eq('user_id', userId)
        .eq('idempotency_key', idempotencyKey)
        .eq('kind', 'income')
        .maybeSingle()
      if (existingError) throw existingError
      let transaction = existing
      if (transaction?.id && transaction.status !== 'posted') {
        throw new Error(
          'Ya existe un ingreso asociado que no está registrado como movimiento activo. Revisa el historial antes de volver a confirmarlo.',
        )
      }
      if (transaction?.id) {
        const { data: updated, error: updateExistingError } = await supabase
          .from('transactions')
          .update({
            account_id: accountId,
            category_id: categoryId,
            amount,
            status: 'posted',
          })
          .eq('user_id', userId)
          .eq('id', transaction.id)
          .eq('idempotency_key', idempotencyKey)
          .select('id')
          .single()
        if (updateExistingError) throw updateExistingError
        transaction = updated
      }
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
            amount,
            occurred_on: occurredOn,
            description: 'Ingreso detectado · ' + item.source_label,
            counterparty: item.source_label,
            notes: appendNote(
              item.reason,
              originalAmountNote({
                amount: item.amount,
                currencyCode: item.currency_code,
                accountCurrency,
              }),
            ),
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
        .update({
          status: 'posted',
          matched_transaction_id: transaction.id,
          account_id: accountId,
        })
        .eq('user_id', userId)
        .eq('id', item.id)
      if (updateError) throw updateError
      await recordNotificationDecisionResolution({
        supabase,
        userId,
        fingerprint: item.fingerprint,
        direction: 'income',
        category: categoryName,
      })
      setNotice(
        `Ingreso de ${formatAmount(amount, foreignCurrency ? accountCurrency : item.currency_code)} registrado en ${accounts.find((account) => account.id === accountId)?.name || 'la cuenta seleccionada'}.`,
      )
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
      if (authError || !authData?.user)
        throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const { error: updateError } = await supabase
        .from('notification_income_candidates')
        .update({ status: 'ignored' })
        .eq('user_id', authData.user.id)
        .eq('id', item.id)
      if (updateError) throw updateError
      await recordNotificationDecisionResolution({
        supabase,
        userId: authData.user.id,
        fingerprint: item.fingerprint,
        direction: 'ignored',
        discarded: true,
      })
      setNotice('Posible ingreso descartado. No se creó ningún movimiento.')
      await loadCaptures(false)
    } catch (ignoreError) {
      setError(
        ignoreError?.message || 'No se pudo descartar el posible ingreso.',
      )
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
      if (authError || !authData?.user)
        throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const { error: updateError } = await supabase
        .from('notification_capture_events')
        .update({ status: 'ignored' })
        .eq('user_id', authData.user.id)
        .in('id', item.eventIds)
      if (updateError) throw updateError
      await recordNotificationDecisionResolution({
        supabase,
        userId: authData.user.id,
        fingerprint: item.id,
        direction: 'ignored',
        discarded: true,
      })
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
          <h2 className="text-sm font-semibold text-slate-100">
            Configuración bancaria
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Autoriza las apps que utilizas. Finanzas creará automáticamente sus
            cuentas o reutilizará las que ya tienes, sin una vinculación manual
            adicional.
          </p>
        </header>
        <BankAppAuthorizationSetup />
      </section>
    )
  }
  return (
    <PendingMovementsReview
      pendingMovementCount={pendingMovementCount}
      loadCaptures={loadCaptures}
      loading={loading}
      error={error}
      notice={notice}
      pendingFixedLink={pendingFixedLink}
      formatAmount={formatAmount}
      formatDate={formatDate}
      linkExistingFixedPayment={linkExistingFixedPayment}
      savingFixedLinkId={savingFixedLinkId}
      setPendingFixedLink={setPendingFixedLink}
      reviewItems={reviewItems}
      sourceLabelMap={sourceLabelMap}
      accountSelections={accountSelections}
      setAccountSelections={setAccountSelections}
      accounts={accounts}
      categorySelections={categorySelections}
      setCategorySelections={setCategorySelections}
      amountSelections={amountSelections}
      setAmountSelections={setAmountSelections}
      categories={categories}
      ignorePendingPurchase={ignorePendingPurchase}
      savingReviewId={savingReviewId}
      registerPendingPurchase={registerPendingPurchase}
      incomeReviewItems={incomeReviewItems}
      incomeAmountSelections={incomeAmountSelections}
      setIncomeAmountSelections={setIncomeAmountSelections}
      incomeAccountSelections={incomeAccountSelections}
      setIncomeAccountSelections={setIncomeAccountSelections}
      accountMappings={accountMappings}
      incomeCategorySelections={incomeCategorySelections}
      setIncomeCategorySelections={setIncomeCategorySelections}
      incomeCategories={incomeCategories}
      ignorePendingIncome={ignorePendingIncome}
      registerPendingIncome={registerPendingIncome}
      onOpenTransfers={onNavigate ? () => onNavigate('Transferencias') : null}
    />
  )
}
