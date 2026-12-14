import {
  BellRing,
  CalendarDays,
  Check,
  CreditCard,
  Receipt,
  Wallet,
} from 'lucide-react'
import { formatDate, money } from '@/components/calendario/calendar-format'

const typeStyles = {
  fixed: 'border-amber-500/25 bg-amber-500/[0.07]',
  installment: 'border-violet-500/25 bg-violet-500/[0.07]',
  expense: 'border-sky-500/25 bg-sky-500/[0.07]',
}

/** Agenda del día seleccionado y presupuestos del mes. */
export default function CalendarSidePanel({
  month,
  selectedDate,
  selectedEvents,
  budgetRows,
  loading,
  abrirPago,
  onOpenReview = null,
}) {
  const availableForSelectedDate = selectedEvents.length > 0
  return (
    <aside className="space-y-4">
      <div
        key={String(selectedDate)}
        className="finance-agenda-in rounded-2xl border border-white/[0.06] bg-slate-900 p-4"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-slate-400">Agenda del día</p>
            <h3 className="mt-0.5 text-base font-semibold text-white first-letter:uppercase">
              {formatDate(selectedDate, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              }) || 'Eventos del día'}
            </h3>
          </div>
          <span className="rounded-lg border border-white/10 bg-slate-950/50 px-2.5 py-1 text-xs font-semibold text-slate-400">
            {selectedEvents.length}{' '}
            {selectedEvents.length === 1 ? 'evento' : 'eventos'}
          </span>
        </div>

        {loading ? (
          <p className="py-5 text-sm text-slate-400">Cargando eventos…</p>
        ) : !availableForSelectedDate ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/25 px-4 py-7 text-center">
            <CalendarDays className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-300">Día libre</p>
            <p className="mt-1 text-xs text-slate-400">
              No hay vencimientos ni movimientos para esta fecha.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {selectedEvents.map((event) => {
              const isPayment =
                event.type === 'fixed' || event.type === 'installment'
              const detectedCharge = event.detectedCharge || null
              const statusLabel = detectedCharge
                ? 'Cargo detectado'
                : event.needsLinking
                  ? 'Falta contabilizar'
                  : event.status === 'paid'
                    ? isPayment
                      ? 'Pagado'
                      : 'Registrado'
                    : 'Pendiente'
              return (
                <article
                  key={event.id}
                  className={'rounded-xl border p-3 ' + typeStyles[event.type]}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className={
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ' +
                        (event.status === 'paid'
                          ? 'bg-emerald-500/10 text-emerald-300'
                          : event.type === 'fixed'
                            ? 'bg-amber-500/10 text-amber-300'
                            : event.type === 'installment'
                              ? 'bg-violet-500/10 text-violet-300'
                              : 'bg-sky-500/10 text-sky-300')
                      }
                    >
                      {event.type === 'fixed' ? (
                        <Receipt className="h-4 w-4" />
                      ) : event.type === 'installment' ? (
                        <CreditCard className="h-4 w-4" />
                      ) : (
                        <Wallet className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-semibold leading-5 text-slate-100">
                          {event.title}
                        </p>
                        <p className="shrink-0 text-sm font-bold tabular-nums text-white">
                          {money(event.amount)}
                        </p>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <span
                          className={
                            'rounded-full px-2 py-0.5 font-semibold ' +
                            (detectedCharge
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : event.needsLinking
                                ? 'bg-amber-500/10 text-amber-300'
                                : event.status === 'paid'
                                  ? 'bg-emerald-500/10 text-emerald-300'
                                  : 'bg-slate-800 text-slate-300')
                          }
                        >
                          {statusLabel}
                        </span>
                        <span className="text-slate-400">
                          {event.type === 'fixed'
                            ? 'Pago fijo'
                            : event.type === 'installment'
                              ? 'Cuota'
                              : 'Gasto'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-slate-400">
                        {detectedCharge
                          ? `Cargo de «${detectedCharge.merchant}»${detectedCharge.source ? ` en ${detectedCharge.source}` : ''} el ${formatDate(detectedCharge.occurredOn, { day: 'numeric', month: 'long' })}. Confírmalo en Revisar.`
                          : event.detail}
                      </p>
                      {event.account && (
                        <p className="text-xs text-slate-400">
                          Cuenta: {event.account}
                        </p>
                      )}
                    </div>
                  </div>
                  {isPayment && detectedCharge && onOpenReview && (
                    <button
                      type="button"
                      onClick={onOpenReview}
                      className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-emerald-950 shadow-sm transition hover:bg-emerald-300"
                    >
                      <BellRing className="h-4 w-4" />
                      Confirmar en Revisar
                    </button>
                  )}
                  {isPayment &&
                    event.canPay &&
                    !(detectedCharge && onOpenReview) && (
                      <button
                        type="button"
                        onClick={() => abrirPago(event)}
                        className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-emerald-950 shadow-sm transition hover:bg-emerald-300"
                      >
                        <Check className="h-4 w-4" />
                        {event.needsLinking
                          ? 'Completar registro del pago'
                          : 'Marcar como pagado'}
                      </button>
                    )}
                  {isPayment && event.status === 'planned' && !event.canPay && (
                    <p className="mt-2 text-xs text-slate-400">
                      Este vencimiento es una previsión. Se habilitará cuando
                      corresponda.
                    </p>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
          <Wallet className="h-4 w-4 text-sky-300" />
          Presupuestos de {month.toLocaleDateString('es-ES', { month: 'long' })}
        </h3>
        {budgetRows.length === 0 ? (
          <p className="text-xs text-slate-400">
            No hay presupuestos para este mes.
          </p>
        ) : (
          <div className="space-y-4">
            {budgetRows.map((budget) => (
              <div key={budget.id}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-slate-200">
                    {budget.category}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-300">
                    {money(budget.spent)} / {money(budget.limit)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={
                      'h-full rounded-full ' +
                      (budget.percent >= 100
                        ? 'bg-rose-500'
                        : budget.percent >= 80
                          ? 'bg-amber-400'
                          : 'bg-emerald-500')
                    }
                    style={{ width: budget.percent + '%' }}
                  />
                </div>
                <div className="mt-1 text-right text-xs text-slate-400">
                  {(budget.limit > 0
                    ? (budget.spent / budget.limit) * 100
                    : 0
                  ).toFixed(0)}{' '}
                  % consumido
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
