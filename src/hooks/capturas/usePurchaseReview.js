import { useState } from 'react'
import { collapseThen } from '@/lib/collapse'
import {
  duplicateSearchRange,
  findPossibleDuplicate,
} from '@/lib/capture-duplicate-check'
import { notifySuccess } from '@/lib/feedback'
import { formatAmount } from '@/lib/capture-format'
import { resolveDetectedAccountId } from '@/lib/capture-review-utils'
import { supabase } from '@/lib/supabase'
import { findFixedPaymentReconciliation } from '@/lib/fixed-payment-reconciliation'
import { parsePositiveIncomeAmount } from '@/lib/income-amount'
import {
  isForeignCurrency,
  originalAmountNote,
  reviewAmountValue,
} from '@/lib/foreign-currency-review'
import { recordNotificationDecisionResolution } from '@/lib/notification-decision-audit'
import { reinforceMerchantRuleFromConfirmation } from '@/lib/merchant-rule-learning'

/** Acciones sobre compras detectadas: registrar, vincular a un pago fijo o descartar. */
export function usePurchaseReview(inbox) {
  const {
    accounts,
    accountMappings = [],
    categories,
    accountSelections,
    categorySelections,
    amountSelections,
    setSavingReviewId,
    setError,
    setNotice,
    pendingFixedLink,
    setPendingFixedLink,
    setSavingFixedLinkId,
    loadCaptures,
  } = inbox
  // Gasto ya apuntado que parece el mismo pago: { itemId, transaction, accountName }.
  const [possibleDuplicate, setPossibleDuplicate] = useState(null)

  /**
   * Registra un gasto detectado. Con `options.expected` (un pago fijo o una
   * cuota de «Pagos esperados») lo vincula a ese pago en lugar de buscar uno, y
   * con `options.silent` no muestra avisos ni recarga: lo hace quien confirma
   * varios a la vez. Devuelve true si el gasto quedó registrado y vinculado.
   */
  const registerPendingPurchase = async (item, options = {}) => {
    const expected = options.expected || null
    const silent = options.silent === true
    const accountId =
      accountSelections[item.id] ||
      resolveDetectedAccountId({
        detectedAccountId: item.accountId,
        sources: item.sources,
        accountMappings,
        accounts,
      })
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
    const amount = parsePositiveIncomeAmount(
      expected ? String(item.amount) : rawAmount,
    )
    if (amount == null) {
      setError(
        foreignCurrency
          ? `Este pago está en ${item.currencyCode}. Escribe el importe en ${accountCurrency} que te cobró el banco.`
          : 'Introduce un importe mayor que 0 € para registrar este gasto.',
      )
      return false
    }
    const categoryId =
      options.categoryId ||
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
      return false
    }
    if (
      !categoryId ||
      !categories.some((category) => category.id === categoryId)
    ) {
      setError('Selecciona una categoría para registrar el gasto.')
      return false
    }

    setSavingReviewId(item.id)
    if (!silent) {
      setError('')
      setNotice('')
    }
    setPendingFixedLink(null)
    if (possibleDuplicate?.itemId === item.id) setPossibleDuplicate(null)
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

      // Un aviso del banco y otro de Google Wallet que no se pudieron unir, o un
      // gasto apuntado a mano, no deben contarse dos veces: si ya hay un gasto con
      // el mismo importe ese día (o el anterior o siguiente), se pregunta primero.
      const range = duplicateSearchRange(occurredOn)
      if (!existing?.id && !expected && !options.allowDuplicate && range) {
        const { data: similar, error: similarError } = await supabase
          .from('transactions')
          .select(
            'id, account_id, amount, occurred_on, description, kind, idempotency_key',
          )
          .eq('user_id', userId)
          .eq('kind', 'expense')
          .eq('status', 'posted')
          .eq('amount', amount)
          .gte('occurred_on', range.from)
          .lte('occurred_on', range.to)
          .limit(10)
        if (similarError) throw similarError
        const duplicate = findPossibleDuplicate(similar, {
          amount,
          occurredOn,
          idempotencyKey,
        })
        if (duplicate) {
          setPossibleDuplicate({
            itemId: item.id,
            transaction: duplicate,
            accountName:
              accounts.find((account) => account.id === duplicate.account_id)
                ?.name || '',
          })
          return false
        }
      }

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

      if (expected) {
        const { error: linkError } =
          expected.kind === 'installment'
            ? await supabase.rpc('register_installment_payment', {
                p_installment_id: expected.installmentId,
                p_account_id: null,
                p_paid_on: null,
                p_existing_transaction_id: transaction.id,
              })
            : await supabase.rpc('link_existing_fixed_payment', {
                p_fixed_payment_id: expected.fixedPaymentId,
                p_transaction_id: transaction.id,
                p_period_key: expected.periodKey,
                p_match_mode: expected.matchMode || 'strict',
                p_merchant: item.merchant || null,
              })
        if (linkError) {
          setError(
            `El gasto de ${formatAmount(amount, 'EUR')} se registró, pero no se pudo marcar «${expected.name}» como pagado. Márcalo desde el calendario.`,
          )
          if (!silent) await loadCaptures(false)
          return false
        }
        if (!silent) {
          notifySuccess(`«${expected.name}» marcado como pagado`)
          await collapseThen('review-' + item.id, () => loadCaptures(false))
        }
        return true
      }

      let linkedPayment = null
      let suggestions = []
      try {
        const { data: fixedPayments, error: fixedPaymentsError } =
          await supabase
            .from('fixed_payments')
            .select(
              'id, name, amount, amount_mode, merchant_patterns, next_due_on, account_id, category_id, status, fixed_payment_records(period_key)',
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
            merchant: item.merchant,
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
              p_match_mode: match.automaticMatch.matchMode,
              p_merchant: item.merchant || null,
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
          `Gasto de ${foreignCurrency ? formatAmount(amount, accountCurrency) : formatAmount(item.amount, item.currencyCode)} registrado en ${accountName} y vinculado a «${linkedPayment.name}»${linkedPayment.exactAmount ? '' : ` (previsto ${formatAmount(linkedPayment.amount, 'EUR')})`}. No se ha creado un segundo movimiento.`,
        )
      } else {
        const message = `Gasto de ${foreignCurrency ? formatAmount(amount, accountCurrency) : formatAmount(item.amount, item.currencyCode)} registrado en ${accountName}.`
        // Si hay que elegir un pago fijo, el aviso se queda junto a esa
        // pregunta; si no, la tarjeta se pliega y avisa abajo con ✓.
        if (suggestions.length === 0) {
          notifySuccess(message)
          await collapseThen('review-' + item.id, () => loadCaptures(false))
          return true
        }
        setNotice(message)
        if (suggestions.length > 0) {
          setPendingFixedLink({
            transactionId: transaction.id,
            occurredOn: transaction.occurred_on || occurredOn,
            amount: Number(transaction.amount ?? item.amount),
            description: transaction.description || item.merchant,
            merchant: item.merchant || null,
            accountName,
            candidates: suggestions,
          })
        }
      }
      await loadCaptures(false)
      return true
    } catch (saveError) {
      setError(saveError?.message || 'No se pudo registrar esta compra.')
      return false
    } finally {
      setSavingReviewId(null)
    }
  }

  /** Confirma de una vez todos los «Pagos esperados» que se pueden registrar. */
  const confirmExpectedPayments = async (entries) => {
    const list = (Array.isArray(entries) ? entries : []).filter(
      (entry) => entry?.item && entry?.match && entry?.categoryId,
    )
    if (list.length === 0) return
    setError('')
    setNotice('')
    let confirmed = 0
    for (const entry of list) {
      const ok = await registerPendingPurchase(entry.item, {
        expected: entry.match,
        categoryId: entry.categoryId,
        silent: true,
      })
      if (ok) confirmed++
    }
    if (confirmed > 0) {
      notifySuccess(
        confirmed === 1
          ? '1 pago marcado como pagado'
          : `${confirmed} pagos marcados como pagados`,
      )
    }
    await loadCaptures(false)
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
          p_match_mode: 'manual',
          p_merchant: pendingFixedLink.merchant || null,
        },
      )
      if (linkError) throw linkError
      setPendingFixedLink(null)
      setNotice(
        data?.alreadyRecorded
          ? `El gasto ya estaba vinculado a «${candidate.name}». No se ha duplicado.`
          : `Gasto vinculado a «${candidate.name}». El calendario ya lo mostrará como pagado, sin crear otro movimiento.${pendingFixedLink.merchant ? ' La próxima vez lo reconoceré solo.' : ''}`,
      )
    } catch (linkError) {
      setError(
        linkError?.message || 'No se pudo vincular el gasto al pago fijo.',
      )
    } finally {
      setSavingFixedLinkId(null)
    }
  }

  /** «Sí, es el mismo»: une el aviso al gasto que ya existía, sin crear otro. */
  const linkPurchaseToExisting = async (item) => {
    const duplicate =
      possibleDuplicate?.itemId === item.id
        ? possibleDuplicate.transaction
        : null
    if (!duplicate?.id) return
    setSavingReviewId(item.id)
    setError('')
    setNotice('')
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || !authData?.user)
        throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.')
      const { error: updateError } = await supabase
        .from('notification_capture_events')
        .update({
          status: 'posted',
          matched_transaction_id: duplicate.id,
          account_id: duplicate.account_id || null,
          account_label: possibleDuplicate.accountName || null,
        })
        .eq('user_id', authData.user.id)
        .in('id', item.eventIds)
      if (updateError) throw updateError
      await recordNotificationDecisionResolution({
        supabase,
        userId: authData.user.id,
        fingerprint: item.id,
        direction: 'expense',
        category: null,
      })
      setPossibleDuplicate(null)
      notifySuccess('Unido al gasto que ya tenías. No se ha duplicado.')
      await collapseThen('review-' + item.id, () => loadCaptures(false))
    } catch (linkError) {
      setError(linkError?.message || 'No se pudo unir el aviso al gasto.')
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
      notifySuccess('Compra descartada')
      await collapseThen('review-' + item.id, () => loadCaptures(false))
    } catch (ignoreError) {
      setError(ignoreError?.message || 'No se pudo descartar la compra.')
    } finally {
      setSavingReviewId(null)
    }
  }

  return {
    registerPendingPurchase,
    confirmExpectedPayments,
    linkExistingFixedPayment,
    ignorePendingPurchase,
    possibleDuplicate,
    setPossibleDuplicate,
    linkPurchaseToExisting,
  }
}
