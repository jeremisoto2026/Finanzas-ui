import { formatEuros } from '@/components/gastos/expense-format'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import PaidAmountField from '@/components/ui/PaidAmountField'
import { X } from 'lucide-react'

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

export default function PlanPaymentDialogs({
  pagoFijoDialog,
  pagoFijoDialogRef,
  onClosePagoFijo,
  onChangePagoFijo,
  onSubmitPagoFijo,
  guardandoPagoFijo,
  cuentasDisponibles,
  pagoCuotaDialog,
  pagoCuotaDialogRef,
  onClosePagoCuota,
  onChangePagoCuota,
  onSubmitPagoCuota,
  guardandoPagoCuota,
  gastosRegistrados,
  comprasCuotas,
}) {
  return (
    <>
      {pagoFijoDialog && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <form
            ref={pagoFijoDialogRef}
            onSubmit={onSubmitPagoFijo}
            role="dialog"
            aria-modal="true"
            aria-labelledby="fixed-payment-dialog-title"
            className="w-full max-w-lg space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 "
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Registrar gasto real
                </p>
                <h2
                  id="fixed-payment-dialog-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  {pagoFijoDialog.pago.nombre}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {formatEuro(Number(pagoFijoDialog.pago.monto))} · Vencimiento{' '}
                  {pagoFijoDialog.pago.fechaInicio}
                </p>
              </div>
              <button
                type="button"
                onClick={onClosePagoFijo}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="block text-sm text-slate-300">
              Cuenta desde la que pagaste
              <FinanceSelect
                required
                value={pagoFijoDialog.accountId}
                onChange={(event) =>
                  onChangePagoFijo({ accountId: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
              >
                <option value="">Seleccionar cuenta</option>
                {cuentasDisponibles.map((cuenta) => (
                  <option key={cuenta.id} value={cuenta.id}>
                    {cuenta.name}
                  </option>
                ))}
              </FinanceSelect>
            </label>
            <PaidAmountField
              id="fixed-payment-paid-amount"
              value={pagoFijoDialog.amount ?? ''}
              plannedAmount={pagoFijoDialog.pago.monto}
              onChange={(amount) => onChangePagoFijo({ amount })}
            />
            <label className="block text-sm text-slate-300">
              Fecha real del pago
              <FinanceDatePicker
                required
                value={pagoFijoDialog.paidOn}
                onChange={(event) =>
                  onChangePagoFijo({ paidOn: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
                type="date"
              />
            </label>
            <p className="text-xs leading-5 text-slate-400">
              Se registrará un gasto por el importe que indiques. Puedes pagarlo
              antes del vencimiento. El mismo periodo no podrá descontarse dos
              veces.
            </p>
            <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
              <button
                type="button"
                onClick={onClosePagoFijo}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoPagoFijo || cuentasDisponibles.length === 0}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
              >
                {guardandoPagoFijo ? 'Registrando…' : 'Marcar como pagado'}
              </button>
            </div>
          </form>
        </div>
      )}

      {pagoCuotaDialog && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
          role="presentation"
        >
          <form
            ref={pagoCuotaDialogRef}
            onSubmit={onSubmitPagoCuota}
            role="dialog"
            aria-modal="true"
            aria-labelledby="installment-payment-dialog-title"
            className="w-full max-w-lg space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 "
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Registrar movimiento
                </p>
                <h2
                  id="installment-payment-dialog-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  {pagoCuotaDialog.compra.concepto}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Cuota {pagoCuotaDialog.cuota.numero} ·{' '}
                  {formatEuros(pagoCuotaDialog.cuota.monto)}
                </p>
              </div>
              <button
                type="button"
                onClick={onClosePagoCuota}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {pagoCuotaDialog.cuota.pagada &&
              !pagoCuotaDialog.cuota.transactionId && (
                <div className="rounded-lg border border-amber-700/50 bg-amber-950/20 p-3 text-xs leading-5 text-amber-200">
                  Esta cuota ya figura como pagada, pero no tiene movimiento
                  asociado. Primero comprueba si ya registraste el gasto para no
                  descontarlo dos veces.
                </div>
              )}
            <label className="block text-sm text-slate-300">
              Cómo quieres contabilizarla
              <FinanceSelect
                value={pagoCuotaDialog.modo}
                onChange={(event) =>
                  onChangePagoCuota({
                    modo: event.target.value,
                    existingTransactionId: '',
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
              >
                <option value="nuevo">
                  Crear automáticamente un gasto nuevo
                </option>
                <option value="existente">
                  Vincular un gasto que ya registré
                </option>
              </FinanceSelect>
            </label>
            {pagoCuotaDialog.modo === 'nuevo' ? (
              <>
                <label className="block text-sm text-slate-300">
                  Cuenta desde la que se pagó
                  <FinanceSelect
                    required
                    value={pagoCuotaDialog.accountId}
                    onChange={(event) =>
                      onChangePagoCuota({ accountId: event.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
                  >
                    <option value="">Seleccionar cuenta</option>
                    {cuentasDisponibles.map((cuenta) => (
                      <option key={cuenta.id} value={cuenta.id}>
                        {cuenta.name}
                      </option>
                    ))}
                  </FinanceSelect>
                </label>
                <label className="block text-sm text-slate-300">
                  Fecha del cargo
                  <FinanceDatePicker
                    required
                    value={pagoCuotaDialog.paidOn}
                    onChange={(event) =>
                      onChangePagoCuota({ paidOn: event.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
                    type="date"
                  />
                </label>
                <p className="text-xs leading-5 text-slate-400">
                  Se creará un gasto por el importe exacto de la cuota y quedará
                  vinculado al calendario. Volver a pulsar no creará un segundo
                  cargo.
                </p>
              </>
            ) : (
              <label className="block text-sm text-slate-300">
                Gastos existentes por el mismo importe
                <FinanceSelect
                  required
                  value={pagoCuotaDialog.existingTransactionId}
                  onChange={(event) =>
                    onChangePagoCuota({
                      existingTransactionId: event.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
                >
                  <option value="">Seleccionar gasto existente</option>
                  {gastosRegistrados
                    .filter(
                      (gasto) =>
                        Number(gasto.monto) ===
                        Number(pagoCuotaDialog.cuota.monto),
                    )
                    .filter(
                      (gasto) =>
                        !comprasCuotas.some((plan) =>
                          plan.historialCuotas?.some(
                            (cuota) => cuota.transactionId === gasto.id,
                          ),
                        ),
                    )
                    .map((gasto) => (
                      <option key={gasto.id} value={gasto.id}>
                        {gasto.fecha} · {gasto.concepto} · {gasto.cuenta} ·{' '}
                        {formatEuros(gasto.monto)}
                      </option>
                    ))}
                </FinanceSelect>
              </label>
            )}
            <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
              <button
                type="button"
                onClick={onClosePagoCuota}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  guardandoPagoCuota ||
                  (pagoCuotaDialog.modo === 'nuevo' &&
                    cuentasDisponibles.length === 0)
                }
                className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {guardandoPagoCuota
                  ? 'Registrando…'
                  : pagoCuotaDialog.modo === 'existente'
                    ? 'Vincular gasto'
                    : 'Registrar pago'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
