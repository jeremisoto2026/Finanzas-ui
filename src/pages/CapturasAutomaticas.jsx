import { useMemo, useState } from 'react'
import PendingMovementsReview from '@/components/notifications/PendingMovementsReview'
import ExpectedPaymentsSection from '@/components/notifications/ExpectedPaymentsSection'
import BankAppAuthorizationSetup from '@/components/BankAppAuthorizationSetup'
import BackgroundDetectionChecklist from '@/components/BackgroundDetectionChecklist'
import RecoveredNoticesBanner from '@/components/notifications/RecoveredNoticesBanner'
import { useCaptureInbox } from '@/hooks/capturas/useCaptureInbox'
import { usePurchaseReview } from '@/hooks/capturas/usePurchaseReview'
import { useIncomeReview } from '@/hooks/capturas/useIncomeReview'
import { formatAmount, formatDate } from '@/lib/capture-format'

export default function CapturasAutomaticas({
  mode = 'review',
  onNavigate,
} = {}) {
  const inbox = useCaptureInbox()
  const {
    registerPendingPurchase,
    confirmExpectedPayments,
    linkExistingFixedPayment,
    ignorePendingPurchase,
    possibleDuplicate,
    setPossibleDuplicate,
    linkPurchaseToExisting,
  } = usePurchaseReview(inbox)
  const { registerPendingIncome, ignorePendingIncome } = useIncomeReview(inbox)
  const {
    incomeReviewItems,
    accounts,
    accountMappings,
    categories,
    incomeCategories,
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
    loading,
    error,
    notice,
    pendingFixedLink,
    setPendingFixedLink,
    savingFixedLinkId,
    sourceLabelMap,
    reviewItems,
    pendingMovementCount,
    loadCaptures,
    expectedMatches,
    rejectExpected,
  } = inbox
  const [confirmingExpected, setConfirmingExpected] = useState(false)

  // Solo entran en «Pagos esperados» los que tienen categoría: la del pago
  // fijo o la compra a cuotas y, si no la tiene, la sugerida para el aviso.
  const expectedEntries = useMemo(() => {
    const byId = new Map(reviewItems.map((item) => [item.id, item]))
    const categoryFor = (item, match) => {
      if (
        match.categoryId &&
        categories.some((category) => category.id === match.categoryId)
      )
        return match.categoryId
      const suggestion = String(item.categorySuggestion || '')
        .trim()
        .toLocaleLowerCase('es')
      return (
        (suggestion &&
          categories.find(
            (category) =>
              category.name.trim().toLocaleLowerCase('es') === suggestion,
          )?.id) ||
        null
      )
    }
    return expectedMatches
      .map((match) => {
        const item = byId.get(match.itemId)
        return item
          ? { item, match, categoryId: categoryFor(item, match) }
          : null
      })
      .filter((entry) => entry?.categoryId)
  }, [expectedMatches, reviewItems, categories])
  const expectedIds = new Set(expectedEntries.map((entry) => entry.item.id))
  const regularReviewItems = reviewItems.filter(
    (item) => !expectedIds.has(item.id),
  )

  const confirmAllExpected = async () => {
    setConfirmingExpected(true)
    try {
      await confirmExpectedPayments(expectedEntries)
    } finally {
      setConfirmingExpected(false)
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
        <BackgroundDetectionChecklist />
        <BankAppAuthorizationSetup />
      </section>
    )
  }
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <RecoveredNoticesBanner />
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
        reviewItems={regularReviewItems}
        expectedCount={expectedEntries.length}
        expectedSection={
          <ExpectedPaymentsSection
            entries={expectedEntries}
            formatAmount={formatAmount}
            formatDate={formatDate}
            sourceLabelMap={sourceLabelMap}
            busy={confirmingExpected || Boolean(savingReviewId)}
            onConfirmAll={confirmAllExpected}
            onReject={rejectExpected}
          />
        }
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
        possibleDuplicate={possibleDuplicate}
        setPossibleDuplicate={setPossibleDuplicate}
        linkPurchaseToExisting={linkPurchaseToExisting}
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
    </div>
  )
}
