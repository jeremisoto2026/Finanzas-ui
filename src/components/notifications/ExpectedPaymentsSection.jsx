import { CalendarCheck, CreditCard, Loader2, Receipt } from 'lucide-react'

// «Pagos esperados que han llegado»: avisos del banco que encajan con un pago
// fijo o una cuota que vence cerca. Se confirman todos de una vez; si alguno
// no lo es, «No es esto» lo devuelve a la lista de gastos normales.
export default function ExpectedPaymentsSection({
  entries,
  formatAmount,
  formatDate,
  sourceLabelMap,
  busy,
  onConfirmAll,
  onReject,
}) {
  if (!entries.length) return null
  const total = entries.length
  return (
    <section
      aria-labelledby="pagos-esperados-titulo"
      className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-emerald-500/15 text-emerald-300">
          <CalendarCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2
            id="pagos-esperados-titulo"
            className="text-sm font-semibold text-slate-100"
          >
            {total === 1
              ? 'Llegó 1 pago esperado'
              : `Llegaron ${total} pagos esperados`}
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-slate-400">
            Coinciden en importe y fecha con tus pagos fijos o cuotas. Al
            confirmarlos quedan pagados en el calendario, sin gastos duplicados.
          </p>
        </div>
      </div>

      <ul className="mt-3 space-y-2">
        {entries.map(({ item, match }) => {
          const Icon = match.kind === 'installment' ? CreditCard : Receipt
          const sources = (item.sources || [])
            .map((source) => sourceLabelMap[source] || source)
            .join(' + ')
          return (
            <li
              key={item.id}
              className="rounded-xl border border-white/[0.06] bg-slate-950/40 p-3"
            >
              <div className="flex items-start gap-3">
                <Icon
                  className={
                    'mt-0.5 h-5 w-5 shrink-0 ' +
                    (match.kind === 'installment'
                      ? 'text-violet-300'
                      : 'text-amber-300')
                  }
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-sm font-semibold text-slate-100">
                      {match.name}
                    </p>
                    <p className="shrink-0 text-sm font-bold tabular-nums text-white">
                      {formatAmount(item.amount, item.currencyCode)}
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs leading-5 text-slate-400">
                    {match.kind === 'installment' ? 'Cuota' : 'Pago fijo'} ·
                    cargo de «{item.merchant}»{sources ? ` en ${sources}` : ''}{' '}
                    · {formatDate(item.occurredAt)}
                  </p>
                  {match.learned && (
                    <p className="mt-0.5 text-xs font-medium text-emerald-300">
                      Ya lo confirmaste antes con este comercio
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => onReject(item.id)}
                  disabled={busy}
                  className="min-h-11 rounded-[10px] px-3 text-[13px] font-semibold text-slate-300 transition-colors hover:bg-slate-800 disabled:opacity-50"
                >
                  No es esto
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        onClick={onConfirmAll}
        disabled={busy}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-emerald-500 px-4 text-[13px] font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
      >
        {busy && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        {total === 1 ? 'Confirmar el pago' : `Confirmar los ${total}`}
      </button>
    </section>
  )
}
