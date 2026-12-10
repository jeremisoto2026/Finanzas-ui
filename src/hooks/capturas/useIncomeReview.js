import { collapseThen } from '@/lib/collapse'
import { notifySuccess } from '@/lib/feedback'
import { formatAmount } from '@/lib/capture-format'
import { resolveDetectedAccountId } from '@/lib/capture-review-utils'
import { supabase } from '@/lib/supabase'
import { parsePositiveIncomeAmount } from '@/lib/income-amount'
import {
  appendNote,
  isForeignCurrency,
  originalAmountNote,
  reviewAmountValue,
} from '@/lib/foreign-currency-review'
import { recordNotificationDecisionResolution } from '@/lib/notification-decision-audit'

/** Acciones sobre ingresos detectados: registrar o descartar. */
export function useIncomeReview(inbox) {
  const {
    accounts,
    accountMappings,
    incomeCategories,
    incomeAccountSelections,
    incomeCategorySelections,
    incomeAmountSelections,
    setSavingReviewId,
    setError,
    setNotice,
    loadCaptures,
  } = inbox

  const registerPendingIncome = async (item) => {
    const accountId =
      incomeAccountSelections[item.id] ||
      resolveDetectedAccountId({
        detectedAccountId: item.account_id,
        sources: [item.source_app],
        accountMappings,
        accounts,
      })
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
      notifySuccess(
        `Ingreso de ${formatAmount(amount, foreignCurrency ? accountCurrency : item.currency_code)} registrado en ${accounts.find((account) => account.id === accountId)?.name || 'la cuenta seleccionada'}.`,
      )
      await collapseThen('review-' + item.id, () => loadCaptures(false))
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
      notifySuccess('Posible ingreso descartado')
      await collapseThen('review-' + item.id, () => loadCaptures(false))
    } catch (ignoreError) {
      setError(
        ignoreError?.message || 'No se pudo descartar el posible ingreso.',
      )
    } finally {
      setSavingReviewId(null)
    }
  }

  return { registerPendingIncome, ignorePendingIncome }
}
