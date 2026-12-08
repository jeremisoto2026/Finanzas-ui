import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import PaidAmountField from '@/components/ui/PaidAmountField'
import { CheckCircle2, RefreshCw, X } from 'lucide-react'
import { formatDate, money } from '@/components/calendario/calendar-format'

/** Diálogo para confirmar el pago de un pago fijo o una cuota. */
export default function CalendarPaymentDialog({
  paymentDialog,
  setPaymentDialog,
  paymentError,
  setPaymentError,
  savingPayment,
  accounts,
  availableExistingExpenses,
  registrarPago,
}) {
  if (!paymentDialog) return null
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="presentation"
    >
      <form
        onSubmit={registrarPago}
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-payment-title"
        className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400">
              {paymentDialog.event.type === 'fixed'
                ? 'Confirmar pago fijo'
                : 'Confirmar cuota'}
            </p>
            <h2
              id="calendar-payment-title"
              className="mt-1 text-lg font-bold text-white"
            >
              {paymentDialog.event.title}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {money(paymentDialog.event.amount)} · Vencimiento{' '}
              {formatDate(paymentDialog.event.date)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPaymentDialog(null)
              setPaymentError('')
            }}
            className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {paymentDialog.event.needsLinking && (
          <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 p-3 text-xs leading-5 text-amber-200">
            Esta cuota figura como pagada, pero todavía no tiene un gasto
            vinculado. Comprueba si ya lo registraste para no descontarlo dos
            veces.
          </div>
        )}

        {paymentDialog.event.type === 'installment' && (
          <label className="block text-sm text-slate-300">
            Cómo quieres registrar el pago
            <FinanceSelect
              value={paymentDialog.mode}
              onChange={(event) =>
                setPaymentDialog((current) => ({
                  ...current,
                  mode: event.target.value,
                  existingTransactionId: '',
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            >
              <option value="nuevo">Crear un gasto nuevo</option>
              <option value="existente">Vincular un gasto ya registrado</option>
            </FinanceSelect>
          </label>
        )}

        {paymentDialog.mode === 'nuevo' ? (
          <>
            <label className="block text-sm text-slate-300">
              Cuenta desde la que se pagó
              <FinanceSelect
                required
                value={paymentDialog.accountId}
                onChange={(event) =>
                  setPaymentDialog((current) => ({
                    ...current,
                    accountId: event.target.value,
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              >
                <option value="">Seleccionar cuenta</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </FinanceSelect>
            </label>
            {paymentDialog.event.type === 'fixed' && (
              <PaidAmountField
                id="calendar-fixed-paid-amount"
                value={paymentDialog.amount ?? ''}
                plannedAmount={paymentDialog.event.amount}
                onChange={(value) =>
                  setPaymentDialog((current) => ({ ...current, amount: value }))
                }
              />
            )}
            <label className="block text-sm text-slate-300">
              Fecha real del pago
              <FinanceDatePicker
                required
                value={paymentDialog.paidOn}
                onChange={(event) =>
                  setPaymentDialog((current) => ({
                    ...current,
                    paidOn: event.target.value,
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                type="date"
              />
            </label>
            {accounts.length === 0 && (
              <p className="rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-xs leading-5 text-amber-200">
                No tienes una cuenta activa en euros disponible. Activa o crea
                una cuenta en Cuentas para poder registrar el pago.
              </p>
            )}
            <p className="text-[11px] leading-5 text-slate-400">
              Se creará un gasto real por el importe exacto y se actualizará el
              saldo de la cuenta seleccionada.
            </p>
          </>
        ) : (
          <label className="block text-sm text-slate-300">
            Gasto ya registrado por el mismo importe
            <FinanceSelect
              required
              value={paymentDialog.existingTransactionId}
              onChange={(event) =>
                setPaymentDialog((current) => ({
                  ...current,
                  existingTransactionId: event.target.value,
                }))
              }
              className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            >
              <option value="">Seleccionar gasto existente</option>
              {availableExistingExpenses.map((expense) => (
                <option key={expense.id} value={expense.id}>
                  {expense.fecha} ·{' '}
                  {expense.concepto || expense.descripcion || 'Gasto'} ·{' '}
                  {expense.cuenta || 'Cuenta'} · {money(expense.monto)}
                </option>
              ))}
            </FinanceSelect>
            {availableExistingExpenses.length === 0 && (
              <span className="mt-1.5 block text-xs text-amber-300">
                No hay gastos libres por este importe. Cambia a «Crear un gasto
                nuevo» solo si todavía no lo registraste.
              </span>
            )}
            <span className="mt-1.5 block text-[11px] leading-5 text-slate-400">
              El gasto quedará vinculado a esta cuota sin crear otro cargo ni
              descontar otra vez el saldo.
            </span>
          </label>
        )}

        {paymentError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-700/50 bg-rose-950/25 p-3 text-xs text-rose-200"
          >
            {paymentError}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => {
              setPaymentDialog(null)
              setPaymentError('')
            }}
            className="min-h-10 rounded-xl bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={
              savingPayment ||
              (paymentDialog.mode === 'nuevo' && accounts.length === 0) ||
              (paymentDialog.mode === 'existente' &&
                availableExistingExpenses.length === 0)
            }
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingPayment ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {savingPayment ? 'Registrando…' : 'Confirmar pago'}
          </button>
        </div>
      </form>
    </div>
  )
}
