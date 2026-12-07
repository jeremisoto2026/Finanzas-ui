import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dateKey } from '@/components/calendario/calendar-format'

/** Cuadrícula mensual con navegación entre meses y marcas de vencimientos. */
export default function CalendarMonthGrid({
  month,
  setMonth,
  monthName,
  days,
  eventsByDate,
  selectedDate,
  setSelectedDate,
  onSelectDay,
  todayKey,
  loading,
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/[0.06] bg-slate-900 p-3 sm:p-5">
      <div className="mb-5 flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Mes anterior"
          onClick={() => {
            const next = new Date(month.getFullYear(), month.getMonth() - 1, 1)
            setMonth(next)
            setSelectedDate(dateKey(next))
          }}
          className="rounded-xl border border-white/10 p-2 text-slate-300 transition hover:bg-slate-800"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="text-center">
          <h2 className="text-lg font-bold text-white first-letter:uppercase">
            {monthName}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Mes siguiente"
          onClick={() => {
            const next = new Date(month.getFullYear(), month.getMonth() + 1, 1)
            setMonth(next)
            setSelectedDate(dateKey(next))
          }}
          className="rounded-xl border border-white/10 p-2 text-slate-300 transition hover:bg-slate-800"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wide text-slate-400 sm:gap-1.5">
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((day) => (
          <div key={day} className="py-2">
            {day}
          </div>
        ))}
      </div>
      {loading ? (
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 35 }, (_, index) => (
            <div
              key={index}
              className="h-20 animate-pulse rounded-xl bg-slate-800/70 sm:h-24"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1.5">
          {days.map((date, index) => {
            if (!date)
              return (
                <div
                  key={'empty-' + index}
                  className="min-h-20 rounded-xl bg-slate-950/25 sm:min-h-24"
                />
              )
            const key = dateKey(date)
            const dayEvents = eventsByDate[key] || []
            const active = selectedDate === key
            const hasPending = dayEvents.some(
              (event) =>
                (event.type === 'fixed' || event.type === 'installment') &&
                event.status === 'planned',
            )
            const hasPaid = dayEvents.some(
              (event) =>
                (event.type === 'fixed' || event.type === 'installment') &&
                event.status === 'paid',
            )
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDay(key)}
                aria-pressed={active}
                className={
                  'min-h-20 rounded-xl border p-1.5 text-left transition sm:min-h-24 sm:p-2 ' +
                  (active
                    ? 'border-emerald-400/80 bg-emerald-500/[0.10] '
                    : 'border-white/[0.06] bg-slate-950/35 hover:border-slate-600 hover:bg-slate-800/60')
                }
              >
                <span
                  className={
                    'inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ' +
                    (key === todayKey
                      ? 'bg-emerald-500 text-white'
                      : active
                        ? 'bg-emerald-500/15 text-emerald-200'
                        : 'text-slate-300')
                  }
                >
                  {date.getDate()}
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1">
                  {dayEvents.slice(0, 4).map((item) => (
                    <span
                      key={item.id}
                      title={item.title}
                      className={
                        'h-1.5 w-1.5 rounded-full ' +
                        (item.status === 'paid'
                          ? 'bg-emerald-400'
                          : item.type === 'fixed'
                            ? 'bg-amber-400'
                            : item.type === 'installment'
                              ? 'bg-violet-400'
                              : 'bg-sky-400')
                      }
                    />
                  ))}
                  {dayEvents.length > 4 && (
                    <span className="text-[9px] text-slate-400">
                      +{dayEvents.length - 4}
                    </span>
                  )}
                </span>
                <span className="mt-1 hidden truncate text-[9px] text-slate-400 sm:block">
                  {dayEvents.length ? dayEvents.length + ' evento(s)' : ''}
                </span>
                {hasPending && (
                  <span className="mt-1 hidden text-[9px] font-semibold text-amber-300 sm:block">
                    Pendiente
                  </span>
                )}
                {!hasPending && hasPaid && (
                  <span className="mt-1 hidden text-[9px] font-semibold text-emerald-300 sm:block">
                    Pagado
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-white/[0.06] pt-4 text-[10px] text-slate-400">
        <span className="flex items-center gap-2">
          <i className="h-2 w-2 rounded-full bg-amber-400" />
          Pago fijo
        </span>
        <span className="flex items-center gap-2">
          <i className="h-2 w-2 rounded-full bg-violet-400" />
          Cuota
        </span>
        <span className="flex items-center gap-2">
          <i className="h-2 w-2 rounded-full bg-sky-400" />
          Gasto
        </span>
        <span className="flex items-center gap-2">
          <i className="h-2 w-2 rounded-full bg-emerald-400" />
          Pagado
        </span>
      </div>
    </div>
  )
}
