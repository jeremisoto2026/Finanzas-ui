import { usePeriodSwipe } from '@/hooks/usePeriodSwipe'
import TweenedEuros from '@/components/ui/TweenedEuros'
import PeriodChange from '@/components/ui/PeriodChange'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { PERIOD_TYPES, periodLabel, shiftPeriod } from '@/lib/expense-periods'

const PERIOD_NAMES = { semana: 'Semana', mes: 'Mes', ano: 'Año' }

/** Selector de periodo, búsqueda, botón de nuevo gasto y total del periodo. */
export default function ExpensePeriodHeader({
  periodType,
  periodAnchor,
  setPeriodAnchor,
  cambiarTipoPeriodo,
  today,
  isCurrentPeriod,
  busquedaAbierta,
  setBusquedaAbierta,
  filtroBusqueda,
  setFiltroBusqueda,
  totalPeriodo,
  movimientos,
  categoria = '',
  variacion,
}) {
  const swipe = usePeriodSwipe({
    onPrevious: () =>
      setPeriodAnchor(shiftPeriod(periodType, periodAnchor, -1)),
    onNext: () => setPeriodAnchor(shiftPeriod(periodType, periodAnchor, 1)),
    canGoNext: !isCurrentPeriod,
  })
  return (
    <>
      <div className="flex items-center gap-2">
        <div
          role="tablist"
          aria-label="Periodo"
          className="relative grid flex-1 grid-cols-3 rounded-xl bg-slate-900 p-1"
        >
          <span
            aria-hidden="true"
            className="finance-seg-thumb absolute inset-y-1 left-1 rounded-[9px] bg-slate-700"
            style={{
              width: 'calc((100% - 0.5rem) / 3)',
              transform: `translateX(${Math.max(0, PERIOD_TYPES.indexOf(periodType)) * 100}%)`,
            }}
          />
          {PERIOD_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={periodType === type}
              onClick={() => cambiarTipoPeriodo(type)}
              className={
                'relative min-h-10 rounded-[9px] text-[13px] font-semibold transition-colors ' +
                (periodType === type
                  ? 'text-slate-100'
                  : 'text-slate-400 hover:text-slate-200')
              }
            >
              {PERIOD_NAMES[type]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setBusquedaAbierta((open) => !open)}
          aria-expanded={busquedaAbierta}
          aria-label="Buscar gasto"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition hover:bg-slate-800"
        >
          <Search className="h-[18px] w-[18px]" />
        </button>
      </div>

      {busquedaAbierta && (
        <label className="relative block">
          <span className="sr-only">Buscar por concepto</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            type="search"
            value={filtroBusqueda}
            onChange={(event) => setFiltroBusqueda(event.target.value)}
            placeholder="Buscar por concepto o comercio"
            className="min-h-11 w-full rounded-xl border border-white/10 bg-slate-950 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-emerald-400"
          />
        </label>
      )}

      <section
        aria-label="Resumen del periodo"
        {...swipe.handlers}
        style={swipe.style}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs font-medium text-slate-400">
            Gastado · {categoria ? categoria + ' · ' : ''}
            {periodLabel(periodType, periodAnchor, today)}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setPeriodAnchor(shiftPeriod(periodType, periodAnchor, -1))
              }
              aria-label="Periodo anterior"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={isCurrentPeriod}
              onClick={() =>
                setPeriodAnchor(shiftPeriod(periodType, periodAnchor, 1))
              }
              aria-label="Periodo siguiente"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100 disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
        <p
          className={
            'mt-1 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums ' +
            (totalPeriodo > 0 ? 'text-rose-400' : 'text-slate-100')
          }
        >
          <TweenedEuros value={totalPeriodo} />
        </p>
        <p className="mt-2 text-[13px] text-slate-400">
          {variacion === null ? (
            movimientos + (movimientos === 1 ? ' movimiento' : ' movimientos')
          ) : (
            <PeriodChange
              change={variacion}
              periodType={periodType}
              upIsGood={false}
            />
          )}
        </p>
      </section>
    </>
  )
}
