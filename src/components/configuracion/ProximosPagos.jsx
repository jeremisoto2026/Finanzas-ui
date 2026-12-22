import { useState } from 'react'
import { CalendarCheck, ChevronDown } from 'lucide-react'
import { describeDueDate } from '@/lib/upcoming-payments'

const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
})
const euros = (cents) => euroFormatter.format(cents / 100)

const VISIBLES = 4

function DateBlock({ date, overdue }) {
  const value = new Date(date + 'T12:00:00')
  return (
    <span
      aria-hidden="true"
      className={
        'flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl leading-none ' +
        (overdue
          ? 'bg-rose-500/10 text-rose-200 ring-1 ring-inset ring-rose-400/20'
          : 'bg-white/[0.04] text-slate-100 ring-1 ring-inset ring-white/[0.06]')
      }
    >
      <span className="text-[15px] font-semibold tabular-nums">
        {value.getDate()}
      </span>
      <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wide opacity-70">
        {value.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}
      </span>
    </span>
  )
}

/**
 * Cabecera de Pagos y presupuestos: lo que hay que pagar en los próximos 30
 * días (pagos fijos y cuotas), con lo vencido primero y un botón para pagar.
 */
export default function ProximosPagos({ upcoming, onPay }) {
  const [verTodos, setVerTodos] = useState(false)
  const { items, totalCents, overdueCents, overdueCount } = upcoming
  const visibles = verTodos ? items : items.slice(0, VISIBLES)

  return (
    <section
      aria-labelledby="proximos-pagos"
      className="overflow-hidden rounded-3xl border border-white/[0.06] bg-[radial-gradient(120%_80%_at_0%_0%,rgba(62,207,142,0.10),transparent_55%)] bg-slate-900"
    >
      <h1 className="sr-only">Pagos y presupuestos</h1>
      <div className="px-5 pb-4 pt-5">
        <p id="proximos-pagos" className="text-xs font-medium text-slate-400">
          Por pagar en los próximos 30 días
        </p>
        <p className="mt-1.5 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-white">
          {euros(totalCents)}
        </p>
        <p className="mt-2 text-[13px] text-slate-400">
          {items.length === 0
            ? 'Nada pendiente'
            : items.length + (items.length === 1 ? ' pago' : ' pagos')}
          {overdueCount > 0 && (
            <span className="font-medium text-rose-300">
              {' · '}
              {euros(overdueCents)}{' '}
              {overdueCount === 1 ? 'vencido' : 'vencidos'}
            </span>
          )}
        </p>
      </div>

      {items.length === 0 ? (
        <div className="flex items-center gap-3 border-t border-white/[0.06] px-5 py-4 text-sm text-slate-300">
          <CalendarCheck
            className="h-5 w-5 shrink-0 text-emerald-300"
            aria-hidden="true"
          />
          Estás al día. No tienes pagos fijos ni cuotas en los próximos 30 días.
        </div>
      ) : (
        <ul className="border-t border-white/[0.06]">
          {visibles.map((item) => (
            <li
              key={item.key}
              className="flex items-center gap-3 border-b border-white/[0.04] px-5 py-3 last:border-0"
            >
              <DateBlock date={item.date} overdue={item.overdue} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-100">
                  {item.name}
                </p>
                <p className="truncate text-xs text-slate-400">
                  <span
                    className={
                      item.overdue
                        ? 'font-medium text-rose-300'
                        : item.daysUntil <= 3
                          ? 'font-medium text-amber-300'
                          : ''
                    }
                  >
                    {item.overdue
                      ? 'Vencido · ' + describeDueDate(item.daysUntil)
                      : describeDueDate(item.daysUntil)}
                  </span>
                  {' · '}
                  {item.detail}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-semibold tabular-nums text-slate-100">
                  {euros(item.amountCents)}
                </span>
                <button
                  type="button"
                  onClick={() => onPay(item)}
                  aria-label={'Marcar como pagado: ' + item.name}
                  className="min-h-8 rounded-lg bg-emerald-400/10 px-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-400/20 active:scale-[0.97]"
                >
                  Pagar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {items.length > VISIBLES && (
        <button
          type="button"
          onClick={() => setVerTodos((value) => !value)}
          aria-expanded={verTodos}
          className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-white/[0.06] text-xs font-semibold text-slate-300 transition hover:bg-white/[0.03] hover:text-white"
        >
          {verTodos ? 'Ver menos' : 'Ver los ' + items.length + ' pagos'}
          <ChevronDown
            className={
              'finance-chevron h-4 w-4' + (verTodos ? ' rotate-180' : '')
            }
            aria-hidden="true"
          />
        </button>
      )}
    </section>
  )
}
