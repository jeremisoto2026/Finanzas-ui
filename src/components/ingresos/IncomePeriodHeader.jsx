import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import {
  PERIOD_TYPES,
  periodLabel,
  previousPeriodName,
  shiftPeriod,
} from '@/lib/expense-periods'
import { formatEuros, PERIOD_NAMES } from './income-format'

export default function IncomePeriodHeader({
  periodType,
  cambiarTipoPeriodo,
  busquedaAbierta,
  setBusquedaAbierta,
  abrirNuevoIngreso,
  filtroBusqueda,
  setFiltroBusqueda,
  periodAnchor,
  setPeriodAnchor,
  today,
  isCurrentPeriod,
  totalPeriodo,
  variacion,
  ingresosDelPeriodo,
}) {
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
          aria-label="Buscar ingreso"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition hover:bg-slate-800"
        >
          <Search className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={abrirNuevoIngreso}
          aria-label="Nuevo ingreso"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-emerald-950 transition hover:bg-emerald-300"
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} />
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
            placeholder="Buscar por concepto o pagador"
            className="min-h-11 w-full rounded-xl border border-white/10 bg-slate-950 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-emerald-400"
          />
        </label>
      )}

      <section aria-label="Resumen del periodo">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-slate-400">
            Recibido · {periodLabel(periodType, periodAnchor, today)}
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
        <p className="mt-1 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-emerald-400">
          +{formatEuros(totalPeriodo)}
        </p>
        <p className="mt-2 text-[13px] text-slate-400">
          {variacion === null ? (
            ingresosDelPeriodo.length +
            (ingresosDelPeriodo.length === 1 ? ' ingreso' : ' ingresos')
          ) : (
            <>
              <span
                className={
                  variacion >= 0 ? 'text-emerald-400' : 'text-rose-300'
                }
              >
                {variacion >= 0 ? '▲' : '▼'} {Math.abs(variacion)} %
              </span>{' '}
              respecto {previousPeriodName(periodType)}
            </>
          )}
        </p>
      </section>
    </>
  )
}
