import FinanceSelect from '@/components/ui/FinanceSelect'
import { getBankSourceLabel } from '@/lib/account-notification-mapping'
import { Loader2, RefreshCw, ShieldCheck, Smartphone, Link2 } from 'lucide-react'
import { foreignCurrencyWarning, needsAccountCurrencyAmount, reviewAmountValue } from '@/lib/foreign-currency-review'

const accountCurrencyOf = (accounts, accountId) =>
  accounts.find((account) => account.id === accountId)?.currency_code || 'EUR'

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
}) {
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
            <Smartphone className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm text-slate-300">No hay gastos pendientes de revisión.</p>
            <p className="mt-1 text-xs text-slate-400">Los cargos que necesitan confirmación aparecerán aquí.</p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {reviewItems.map((item) => {
              const accountCurrency = accountCurrencyOf(accounts, accountSelections[item.id] ?? item.accountId ?? '')
              const currencyWarning = foreignCurrencyWarning({ kind: 'expense', amount: item.amount, currencyCode: item.currencyCode, accountCurrency })
              const missingAccountAmount = needsAccountCurrencyAmount({ selection: amountSelections[item.id], currencyCode: item.currencyCode, accountCurrency })
              return (
              <article key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-white">{item.merchant}</h3>
                    <p className="mt-1 text-xs text-slate-400">{formatDate(item.occurredAt)}</p>
                  </div>
                  <span className={'rounded-full px-2.5 py-1 text-[11px] font-semibold ' + (item.isPaired ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300')}>
                    {item.isPaired ? 'Avisos unidos' : 'Pendiente de revisión'}
                  </span>
                </div>
                <div className="mt-3">
                  {item.amount > 0
                    ? <p className="text-2xl font-bold text-emerald-300">{formatAmount(item.amount, item.currencyCode)}</p>
                    : <p className="text-sm font-semibold text-amber-300">Importe no extraído por el banco · requiere confirmación manual</p>}
                  {item.amountMismatch && item.suggestedAmount != null && (
                    <p role="status" className="mt-2 text-xs text-amber-300">
                      La IA sugirió {formatAmount(item.suggestedAmount, item.currencyCode)}; prevalece el importe extraído por el banco ({formatAmount(item.amount, item.currencyCode)}).
                    </p>
                  )}
                  {item.amountSource === 'ai' && item.suggestedAmount != null && (
                    <p role="status" className="mt-2 text-xs text-amber-300">
                      La IA sugiere {formatAmount(item.suggestedAmount, item.currencyCode)}. Escríbelo o corrígelo para confirmar el gasto.
                    </p>
                  )}
                  {currencyWarning && (
                    <p role="alert" className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">{currencyWarning}</p>
                  )}
                </div>
                {item.ownTransferHint && (
                  <div role="note" className="mt-3 rounded-lg border border-violet-500/30 bg-violet-500/10 p-3">
                    <p className="text-xs font-semibold text-violet-200">¿Es un traspaso entre tus cuentas?</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-300">Si solo has movido dinero entre tus cuentas, no es un gasto ni un ingreso. Descártalo o regístralo en Transferencias.</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => ignorePendingPurchase(item)} disabled={savingReviewId === item.id} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">Descartar</button>
                      {onOpenTransfers && (
                        <button type="button" onClick={onOpenTransfers} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500">Abrir Transferencias</button>
                      )}
                    </div>
                  </div>
                )}
                <label className="mt-3 block text-xs font-medium text-slate-300">Importe del gasto (€)
                  <input
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]+([,.][0-9]{1,2})?"
                    required
                    value={reviewAmountValue({ selection: amountSelections[item.id], amount: item.amount, currencyCode: item.currencyCode, accountCurrency })}
                    onChange={(event) => setAmountSelections((current) => ({ ...current, [item.id]: event.target.value }))}
                    placeholder="0,00"
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
                  />
                </label>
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
                <p className="mt-2 text-xs text-slate-400">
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
                  <button type="button" onClick={() => registerPendingPurchase(item)} disabled={savingReviewId === item.id || accounts.length === 0 || categories.length === 0 || missingAccountAmount} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">{savingReviewId === item.id ? 'Guardando…' : 'Registrar gasto'}</button>
                </div>
              </article>
              )
            })}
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
            {incomeReviewItems.map((item) => {
              const accountCurrency = accountCurrencyOf(accounts, incomeAccountSelections[item.id] ?? item.account_id ?? accountMappings.find((mapping) => mapping.source_app === item.source_app)?.account_id ?? '')
              const currencyWarning = foreignCurrencyWarning({ kind: 'income', amount: item.amount, currencyCode: item.currency_code, accountCurrency })
              const missingAccountAmount = needsAccountCurrencyAmount({ selection: incomeAmountSelections[item.id], currencyCode: item.currency_code, accountCurrency })
              return (
              <article key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-white">{item.source_label} · Posible ingreso</h3>
                    <p className="mt-1 text-xs text-slate-400">{formatDate(item.occurred_at)}</p>
                  </div>
                  <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">Confirmación manual</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">{item.amount == null ? 'Importe no identificado · introdúcelo manualmente' : 'Importe detectado · puedes corregirlo'}</span>
                  <span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300">Revisión manual</span>
                </div>
                {item.amount_mismatch && item.suggested_amount != null && (
                  <p role="status" className="mt-2 text-xs text-amber-300">
                    La IA sugirió {formatAmount(item.suggested_amount, item.currency_code)}; prevalece el importe extraído por el banco ({formatAmount(item.amount, item.currency_code)}).
                  </p>
                )}
                {item.amount_source === 'ai' && item.suggested_amount != null && (
                  <p role="status" className="mt-2 text-xs text-amber-300">
                    La IA sugiere {formatAmount(item.suggested_amount, item.currency_code)}. Escríbelo o corrígelo para confirmar el ingreso.
                  </p>
                )}
                {currencyWarning && (
                  <p role="alert" className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">{currencyWarning}</p>
                )}
                <p className="mt-2 text-xs text-slate-400">{item.reason}</p>
                {item.own_transfer_hint === true && (
                  <div role="note" className="mt-3 rounded-lg border border-violet-500/30 bg-violet-500/10 p-3">
                    <p className="text-xs font-semibold text-violet-200">¿Es un traspaso entre tus cuentas?</p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-300">Si solo has movido dinero entre tus cuentas, no es un gasto ni un ingreso. Descártalo o regístralo en Transferencias.</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => ignorePendingIncome(item)} disabled={savingReviewId === item.id} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">Descartar</button>
                      {onOpenTransfers && (
                        <button type="button" onClick={onOpenTransfers} className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500">Abrir Transferencias</button>
                      )}
                    </div>
                  </div>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-medium text-slate-300">Importe del ingreso (€)
                    <input
                      type="text"
                      inputMode="decimal"
                      pattern="[0-9]+([,.][0-9]{1,2})?"
                      required
                      value={reviewAmountValue({ selection: incomeAmountSelections[item.id], amount: item.amount, currencyCode: item.currency_code, accountCurrency })}
                      onChange={(event) => setIncomeAmountSelections((current) => ({ ...current, [item.id]: event.target.value }))}
                      placeholder="0,00"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white"
                    />
                  </label>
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
                  <button type="button" onClick={() => registerPendingIncome(item)} disabled={savingReviewId === item.id || accounts.length === 0 || incomeCategories.length === 0 || missingAccountAmount} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50">{savingReviewId === item.id ? 'Guardando…' : 'Confirmar y registrar ingreso'}</button>
                </div>
              </article>
              )
            })}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
          <div>
            <h2 className="text-sm font-semibold text-white">Privacidad y seguridad</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              El texto del aviso solo se envía a Cloudflare cuando has dado consentimiento para IA y siempre después de redactar identificadores sensibles.
              La anonimización de nombres de Bizum y transferencias está activada por defecto y se puede cambiar en Ajustes; sin consentimiento, el texto no se envía.
              No se solicitan ni almacenan datos completos de tarjetas bancarias. Finanzas asocia cada app autorizada a su cuenta correspondiente.
              Los casos ambiguos quedan pendientes de revisión. Todo se guarda bajo tu sesión y RLS.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
