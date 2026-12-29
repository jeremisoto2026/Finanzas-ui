import { useState } from 'react'
import CategorySelect from '@/components/ui/CategorySelect'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { resolveDetectedAccountId } from '@/lib/capture-review-utils'
import { getBankSourceLabel } from '@/lib/account-notification-mapping'
import {
  AlertCircle,
  Check,
  ChevronDown,
  Landmark,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import {
  foreignCurrencyWarning,
  needsAccountCurrencyAmount,
  reviewAmountValue,
} from '@/lib/foreign-currency-review'

const accountCurrencyOf = (accounts, accountId) =>
  accounts.find((account) => account.id === accountId)?.currency_code || 'EUR'

const fieldClass =
  'mt-1.5 min-h-11 w-full rounded-[10px] border border-white/10 bg-slate-950 px-3 text-sm text-slate-100 outline-none focus:border-emerald-400'
const labelClass = 'block text-xs font-medium text-slate-400'
const ghostButton =
  'min-h-11 rounded-[10px] border border-white/10 px-4 text-[13px] font-semibold text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-50'
const primaryButton =
  'min-h-11 rounded-[10px] px-4 text-[13px] font-semibold transition-colors disabled:bg-slate-800 disabled:text-slate-400'
const cardClass = 'rounded-2xl border border-white/[0.06] bg-slate-900 p-4'

// Si la detección ya sabe la cuenta, se muestra resumida con «Cambiar» en lugar
// de pedirla otra vez. Sin cuenta conocida se muestra el selector de siempre.
function AccountField({ label, accounts, selection, detectedId, onChange }) {
  const [editing, setEditing] = useState(false)
  const detected = accounts.find((account) => account.id === detectedId)
  if (detected && selection === undefined && !editing) {
    return (
      <div className={labelClass}>
        {label}
        <div className="mt-1.5 flex min-h-11 items-center gap-2.5 rounded-[10px] border border-emerald-500/20 bg-emerald-500/[0.06] px-3">
          <Landmark className="h-4 w-4 shrink-0 text-emerald-300" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-slate-100">
              {detected.name}
            </span>
            <span className="block text-xs text-emerald-300/80">
              Detectada automáticamente
            </span>
          </span>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10"
          >
            Cambiar
          </button>
        </div>
      </div>
    )
  }
  return (
    <label className={labelClass}>
      {label}
      <FinanceSelect
        value={selection || detectedId || ''}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
      >
        <option value="">Selecciona una cuenta</option>
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </FinanceSelect>
    </label>
  )
}

// El gasto parece estar ya apuntado: se pregunta antes de crear otro.
function DuplicateQuestion({
  duplicate,
  formatAmount,
  formatDate,
  onSame,
  onDifferent,
  disabled,
}) {
  const { transaction, accountName } = duplicate
  return (
    <div role="alert" className="mt-3.5 rounded-xl bg-slate-800 p-3.5">
      <p className="text-sm font-semibold text-slate-100">
        ¿Ya lo tienes apuntado?
      </p>
      <p className="mb-3 mt-1 text-[13px] leading-5 text-slate-400">
        Ya hay un gasto de {formatAmount(Number(transaction.amount), 'EUR')} el{' '}
        {formatDate(transaction.occurred_on)}
        {transaction.description ? ` («${transaction.description}»)` : ''}
        {accountName ? ` en ${accountName}` : ''}. Si es el mismo pago, lo uno a
        ese gasto para no contarlo dos veces.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onDifferent}
          disabled={disabled}
          className={ghostButton + ' flex-1'}
        >
          No, es otro gasto
        </button>
        <button
          type="button"
          onClick={onSame}
          disabled={disabled}
          className={
            primaryButton +
            ' flex-1 bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
          }
        >
          Sí, es el mismo
        </button>
      </div>
    </div>
  )
}

function GroupHeading({ title, count }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <h2 className="text-xs font-semibold text-slate-400">{title}</h2>
      <span className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-300">
        {count}
      </span>
    </div>
  )
}

function OwnTransferQuestion({ onDiscard, onOpenTransfers, disabled }) {
  return (
    <div role="note" className="mt-3.5 rounded-xl bg-slate-800 p-3.5">
      <p className="text-sm font-semibold text-slate-100">
        ¿Es un traspaso entre tus cuentas?
      </p>
      <p className="mb-3 mt-1 text-[13px] leading-5 text-slate-400">
        Mover dinero entre tus cuentas no es un gasto ni un ingreso. Descártalo
        o regístralo en Transferencias.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onDiscard}
          disabled={disabled}
          className={ghostButton + ' flex-1'}
        >
          Descartar
        </button>
        {onOpenTransfers && (
          <button
            type="button"
            onClick={onOpenTransfers}
            className="min-h-11 flex-1 rounded-[10px] bg-slate-100 px-4 text-[13px] font-semibold text-slate-950 transition-colors hover:bg-white"
          >
            Abrir Transferencias
          </button>
        )}
      </div>
    </div>
  )
}

function Notice({ children, tone = 'amber', role = 'status' }) {
  const tones = {
    amber: 'border-amber-400/20 bg-amber-400/[0.08] text-amber-100',
  }
  return (
    <div
      role={role}
      className={
        'mt-3 flex gap-2.5 rounded-[10px] border p-3 text-[13px] leading-5 ' +
        tones[tone]
      }
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
      <span>{children}</span>
    </div>
  )
}

export default function PendingMovementsReview({
  pendingMovementCount,
  loadCaptures,
  loading,
  error,
  notice,
  pendingFixedLink,
  formatAmount,
  formatDate,
  linkExistingFixedPayment,
  savingFixedLinkId,
  setPendingFixedLink,
  reviewItems,
  sourceLabelMap,
  accountSelections,
  setAccountSelections,
  accounts,
  categorySelections,
  setCategorySelections,
  amountSelections,
  setAmountSelections,
  categories,
  ignorePendingPurchase,
  savingReviewId,
  registerPendingPurchase,
  possibleDuplicate,
  linkPurchaseToExisting,
  incomeReviewItems,
  incomeAmountSelections,
  setIncomeAmountSelections,
  incomeAccountSelections,
  setIncomeAccountSelections,
  accountMappings,
  incomeCategorySelections,
  setIncomeCategorySelections,
  incomeCategories,
  ignorePendingIncome,
  registerPendingIncome,
  onOpenTransfers = null,
  expectedSection = null,
  expectedCount = 0,
}) {
  const nothingPending =
    !loading &&
    expectedCount === 0 &&
    reviewItems.length === 0 &&
    incomeReviewItems.length === 0
  return (
    <section className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-[17px] font-semibold text-slate-100">
            Por revisar
            <span className="rounded-full bg-slate-900 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-300">
              {pendingMovementCount}
            </span>
          </h1>
          <p className="mt-1 text-[13px] leading-5 text-slate-400">
            Nada se registra sin tu confirmación. Revisa el importe, la cuenta y
            la categoría.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadCaptures()}
          disabled={loading}
          aria-label="Actualizar movimientos pendientes"
          title="Actualizar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/25 bg-rose-500/[0.08] p-3 text-sm text-rose-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] p-3 text-sm text-emerald-200"
        >
          {notice}
        </p>
      )}

      {pendingFixedLink && (
        <section
          className={cardClass}
          aria-label="Vincular gasto a un pago fijo"
        >
          <div className="flex items-start gap-3">
            <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-slate-100">
                ¿Este gasto corresponde a un pago fijo?
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-400">
                El gasto ya está registrado. Puedes enlazarlo con un vencimiento
                sin crear otro movimiento.
              </p>
              <p className="mt-2 text-xs font-medium text-slate-300">
                {pendingFixedLink.description} ·{' '}
                {formatAmount(pendingFixedLink.amount)} ·{' '}
                {pendingFixedLink.accountName}
              </p>
              <div className="mt-3 space-y-2">
                {pendingFixedLink.candidates.map((candidate) => (
                  <div
                    key={candidate.paymentId}
                    className="flex flex-col gap-2 rounded-xl bg-slate-800 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-100">
                        {candidate.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {formatAmount(candidate.amount)} · vencimiento{' '}
                        {formatDate(candidate.periodKey)}
                        {candidate.amountDifference > 0
                          ? ` · diferencia ${formatAmount(candidate.amountDifference)}`
                          : ''}
                      </p>
                      {candidate.accountMismatch && (
                        <p className="mt-1 text-xs text-amber-300">
                          La cuenta del pago fijo es distinta; confirma que este
                          movimiento corresponde a ese pago.
                        </p>
                      )}
                      {candidate.matchMode === 'manual' && (
                        <p className="mt-1 text-xs text-amber-300">
                          El importe es bastante distinto del previsto.
                          Vincúlalo solo si es este pago; la próxima vez lo
                          reconoceré solo.
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => linkExistingFixedPayment(candidate)}
                      disabled={savingFixedLinkId === candidate.paymentId}
                      className={
                        primaryButton +
                        ' shrink-0 bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
                      }
                    >
                      {savingFixedLinkId === candidate.paymentId
                        ? 'Vinculando…'
                        : 'Vincular sin duplicar'}
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingFixedLink(null)}
                className={ghostButton + ' mt-3'}
              >
                Ahora no
              </button>
            </div>
          </div>
        </section>
      )}

      {loading && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400"
        >
          <Loader2 className="h-5 w-5 animate-spin" /> Consultando capturas…
        </div>
      )}

      {nothingPending && (
        <div className={cardClass + ' py-12 text-center'}>
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-400">
            <Check className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-200">
            Todo revisado
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Los gastos e ingresos detectados en los avisos de tu banco
            aparecerán aquí.
          </p>
        </div>
      )}

      {!loading && expectedSection}

      {!loading && reviewItems.length > 0 && (
        <div className="space-y-3">
          <GroupHeading title="Gastos pendientes" count={reviewItems.length} />
          {reviewItems.map((item) => {
            const detectedAccountId = resolveDetectedAccountId({
              detectedAccountId: item.accountId,
              sources: item.sources,
              accountMappings,
              accounts,
            })
            const accountCurrency = accountCurrencyOf(
              accounts,
              accountSelections[item.id] || detectedAccountId,
            )
            const currencyWarning = foreignCurrencyWarning({
              kind: 'expense',
              amount: item.amount,
              currencyCode: item.currencyCode,
              accountCurrency,
            })
            const missingAccountAmount = needsAccountCurrencyAmount({
              selection: amountSelections[item.id],
              currencyCode: item.currencyCode,
              accountCurrency,
            })
            const sourceNames = item.sources.map(
              (source) =>
                sourceLabelMap[source] ||
                getBankSourceLabel(source, sourceLabelMap),
            )
            const disabled =
              savingReviewId === item.id ||
              accounts.length === 0 ||
              categories.length === 0 ||
              missingAccountAmount
            return (
              <article
                key={item.id}
                data-collapse-id={'review-' + item.id}
                className={cardClass}
                aria-label={'Gasto en ' + item.merchant}
              >
                <div className="flex justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold text-slate-100">
                      {item.merchant}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {[...sourceNames, formatDate(item.occurredAt), 'Gasto']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  {item.amount > 0 ? (
                    <p className="shrink-0 text-lg font-bold tabular-nums text-slate-100">
                      {formatAmount(item.amount, item.currencyCode)}
                    </p>
                  ) : (
                    <p className="shrink-0 text-xs font-semibold text-amber-300">
                      Sin importe
                    </p>
                  )}
                </div>
                {item.isPaired && (
                  <p className="mt-2 inline-flex rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    Avisos unidos
                  </p>
                )}
                {!(item.amount > 0) && (
                  <Notice>
                    Importe no extraído por el banco · requiere confirmación
                    manual
                  </Notice>
                )}
                {item.amountMismatch && item.suggestedAmount != null && (
                  <Notice>
                    La IA sugirió{' '}
                    {formatAmount(item.suggestedAmount, item.currencyCode)};
                    prevalece el importe extraído por el banco (
                    {formatAmount(item.amount, item.currencyCode)}).
                  </Notice>
                )}
                {item.amountSource === 'ai' && item.suggestedAmount != null && (
                  <Notice>
                    La IA sugiere{' '}
                    {formatAmount(item.suggestedAmount, item.currencyCode)}.
                    Escríbelo o corrígelo para confirmar el gasto.
                  </Notice>
                )}
                {currencyWarning && (
                  <Notice role="alert">{currencyWarning}</Notice>
                )}
                {item.ownTransferHint && (
                  <OwnTransferQuestion
                    onDiscard={() => ignorePendingPurchase(item)}
                    onOpenTransfers={onOpenTransfers}
                    disabled={savingReviewId === item.id}
                  />
                )}
                <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                  <label className={labelClass + ' sm:col-span-2'}>
                    Importe del gasto (€)
                    <input
                      type="text"
                      inputMode="decimal"
                      pattern="[0-9]+([,.][0-9]{1,2})?"
                      required
                      value={reviewAmountValue({
                        selection: amountSelections[item.id],
                        amount: item.amount,
                        currencyCode: item.currencyCode,
                        accountCurrency,
                      })}
                      onChange={(event) =>
                        setAmountSelections((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                      placeholder="0,00"
                      className={fieldClass + ' tabular-nums'}
                    />
                  </label>
                  <AccountField
                    label="Cuenta del cargo"
                    accounts={accounts}
                    selection={accountSelections[item.id]}
                    detectedId={detectedAccountId}
                    onChange={(value) =>
                      setAccountSelections((current) => ({
                        ...current,
                        [item.id]: value,
                      }))
                    }
                  />
                  <label className={labelClass}>
                    Categoría del gasto
                    <CategorySelect
                      direction="expense"
                      value={
                        categorySelections[item.id] ??
                        categories.find(
                          (category) =>
                            item.categorySuggestion &&
                            category.name.trim().toLocaleLowerCase('es') ===
                              item.categorySuggestion
                                .trim()
                                .toLocaleLowerCase('es'),
                        )?.id ??
                        ''
                      }
                      onChange={(event) =>
                        setCategorySelections((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="">Selecciona una categoría</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </CategorySelect>
                  </label>
                </div>
                <p className="mt-2.5 text-xs text-slate-400">
                  {item.categorySuggestion
                    ? 'Sugerencia: ' + item.categorySuggestion + ' · '
                    : ''}
                  {item.accountLabel || 'Origen detectado automáticamente'}
                </p>
                {possibleDuplicate?.itemId === item.id ? (
                  <DuplicateQuestion
                    duplicate={possibleDuplicate}
                    formatAmount={formatAmount}
                    formatDate={formatDate}
                    disabled={savingReviewId === item.id}
                    onSame={() => linkPurchaseToExisting(item)}
                    onDifferent={() =>
                      registerPendingPurchase(item, { allowDuplicate: true })
                    }
                  />
                ) : (
                  <div className="mt-3.5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => ignorePendingPurchase(item)}
                      disabled={savingReviewId === item.id}
                      className={ghostButton}
                    >
                      Descartar
                    </button>
                    <button
                      type="button"
                      onClick={() => registerPendingPurchase(item)}
                      disabled={disabled}
                      className={
                        primaryButton +
                        ' bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
                      }
                    >
                      {savingReviewId === item.id
                        ? 'Guardando…'
                        : 'Registrar gasto'}
                    </button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {!loading && incomeReviewItems.length > 0 && (
        <div className="space-y-3">
          <GroupHeading
            title="Ingresos pendientes"
            count={incomeReviewItems.length}
          />
          {incomeReviewItems.map((item) => {
            const detectedAccountId = resolveDetectedAccountId({
              detectedAccountId: item.account_id,
              sources: [item.source_app],
              accountMappings,
              accounts,
            })
            const accountCurrency = accountCurrencyOf(
              accounts,
              incomeAccountSelections[item.id] || detectedAccountId,
            )
            const currencyWarning = foreignCurrencyWarning({
              kind: 'income',
              amount: item.amount,
              currencyCode: item.currency_code,
              accountCurrency,
            })
            const missingAccountAmount = needsAccountCurrencyAmount({
              selection: incomeAmountSelections[item.id],
              currencyCode: item.currency_code,
              accountCurrency,
            })
            return (
              <article
                key={item.id}
                data-collapse-id={'review-' + item.id}
                className={cardClass}
                aria-label={'Posible ingreso de ' + item.source_label}
              >
                <div className="flex justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold text-slate-100">
                      {item.source_label} · Posible ingreso
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {formatDate(item.occurred_at)} · Ingreso
                    </p>
                  </div>
                  {item.amount != null ? (
                    <p className="shrink-0 text-lg font-bold tabular-nums text-emerald-400">
                      +{formatAmount(item.amount, item.currency_code)}
                    </p>
                  ) : (
                    <p className="shrink-0 text-xs font-semibold text-amber-300">
                      Sin importe
                    </p>
                  )}
                </div>
                <p className="mt-2 text-[13px] leading-5 text-slate-400">
                  {item.reason}
                </p>
                {item.amount == null && (
                  <Notice>
                    Importe no identificado · introdúcelo manualmente
                  </Notice>
                )}
                {item.amount_mismatch && item.suggested_amount != null && (
                  <Notice>
                    La IA sugirió{' '}
                    {formatAmount(item.suggested_amount, item.currency_code)};
                    prevalece el importe extraído por el banco (
                    {formatAmount(item.amount, item.currency_code)}).
                  </Notice>
                )}
                {item.amount_source === 'ai' &&
                  item.suggested_amount != null && (
                    <Notice>
                      La IA sugiere{' '}
                      {formatAmount(item.suggested_amount, item.currency_code)}.
                      Escríbelo o corrígelo para confirmar el ingreso.
                    </Notice>
                  )}
                {currencyWarning && (
                  <Notice role="alert">{currencyWarning}</Notice>
                )}
                {item.own_transfer_hint === true && (
                  <OwnTransferQuestion
                    onDiscard={() => ignorePendingIncome(item)}
                    onOpenTransfers={onOpenTransfers}
                    disabled={savingReviewId === item.id}
                  />
                )}
                <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                  <label className={labelClass + ' sm:col-span-2'}>
                    Importe del ingreso (€)
                    <input
                      type="text"
                      inputMode="decimal"
                      pattern="[0-9]+([,.][0-9]{1,2})?"
                      required
                      value={reviewAmountValue({
                        selection: incomeAmountSelections[item.id],
                        amount: item.amount,
                        currencyCode: item.currency_code,
                        accountCurrency,
                      })}
                      onChange={(event) =>
                        setIncomeAmountSelections((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                      placeholder="0,00"
                      className={fieldClass + ' tabular-nums'}
                    />
                  </label>
                  <AccountField
                    label="Cuenta donde recibiste el dinero"
                    accounts={accounts}
                    selection={incomeAccountSelections[item.id]}
                    detectedId={detectedAccountId}
                    onChange={(value) =>
                      setIncomeAccountSelections((current) => ({
                        ...current,
                        [item.id]: value,
                      }))
                    }
                  />
                  <label className={labelClass}>
                    Categoría del ingreso
                    <CategorySelect
                      direction="income"
                      value={
                        incomeCategorySelections[item.id] ||
                        (incomeCategories.some(
                          (category) =>
                            category.name === item.suggested_category,
                        )
                          ? item.suggested_category
                          : '')
                      }
                      onChange={(event) =>
                        setIncomeCategorySelections((current) => ({
                          ...current,
                          [item.id]: event.target.value,
                        }))
                      }
                      className={fieldClass}
                    >
                      <option value="">Selecciona una categoría</option>
                      {incomeCategories.map((category) => (
                        <option key={category.name} value={category.name}>
                          {category.name}
                        </option>
                      ))}
                    </CategorySelect>
                  </label>
                </div>
                <div className="mt-3.5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => ignorePendingIncome(item)}
                    disabled={savingReviewId === item.id}
                    className={ghostButton}
                  >
                    Descartar
                  </button>
                  <button
                    type="button"
                    onClick={() => registerPendingIncome(item)}
                    disabled={
                      savingReviewId === item.id ||
                      accounts.length === 0 ||
                      incomeCategories.length === 0 ||
                      missingAccountAmount
                    }
                    className={
                      primaryButton +
                      ' bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
                    }
                  >
                    {savingReviewId === item.id
                      ? 'Guardando…'
                      : 'Confirmar y registrar ingreso'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <details className="group px-1 pt-1 text-xs leading-5 text-slate-400">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 font-medium text-slate-300 marker:hidden [&::-webkit-details-marker]:hidden">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          Cómo se protegen tus avisos
          <ChevronDown className="ml-auto h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <p className="pb-2 pl-[26px]">
          El texto del aviso solo se envía a Cloudflare cuando has dado
          consentimiento para IA y siempre después de redactar identificadores
          sensibles. La anonimización de nombres de Bizum y transferencias está
          activada por defecto y se puede cambiar en Ajustes; sin
          consentimiento, el texto no se envía. No se solicitan ni almacenan
          datos completos de tarjetas bancarias. Finanzas asocia cada app
          autorizada a su cuenta correspondiente. Los casos ambiguos quedan
          pendientes de revisión. Todo se guarda bajo tu sesión y RLS.
        </p>
      </details>
    </section>
  )
}
