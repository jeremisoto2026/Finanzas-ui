import PendingMovementsReview from '@/components/notifications/PendingMovementsReview'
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
    linkExistingFixedPayment,
    ignorePendingPurchase,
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
  } = inbox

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
    </div>
  )
}
