import ChipIndicator from '@/components/ui/ChipIndicator'
import { formatEuros } from '@/components/gastos/expense-format'

const chipClass = (active) =>
  'relative z-10 min-h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs transition-colors ' +
  (active
    ? 'font-semibold text-slate-950'
    : 'border border-white/10 font-medium text-slate-300 hover:bg-slate-800')

/** Chips para filtrar por categoría y reparto del gasto del periodo. */
export default function ExpenseCategoryFilters({
  categoriasDelPeriodo,
  filtroCategoria,
  setFiltroCategoria,
  resumenCategorias,
  totalPeriodo,
}) {
  return (
    <>
      {categoriasDelPeriodo.length > 0 && (
        <div
          className="relative -mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0"
          role="group"
          aria-label="Filtrar por categoría"
        >
          <ChipIndicator selected={filtroCategoria} />
          <button
            type="button"
            aria-pressed={!filtroCategoria}
            onClick={() => setFiltroCategoria('')}
            className={chipClass(!filtroCategoria)}
          >
            Todas
          </button>
          {categoriasDelPeriodo.map((categoria) => (
            <button
              key={categoria}
              type="button"
              aria-pressed={filtroCategoria === categoria}
              onClick={() =>
                setFiltroCategoria(
                  filtroCategoria === categoria ? '' : categoria,
                )
              }
              className={chipClass(filtroCategoria === categoria)}
            >
              {categoria}
            </button>
          ))}
        </div>
      )}

      {!filtroCategoria && resumenCategorias.length > 1 && (
        <section
          aria-label="En qué se va tu dinero"
          className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4"
        >
          <h2 className="mb-3 text-sm font-semibold text-slate-100">
            En qué se va tu dinero
          </h2>
          <div className="space-y-3">
            {resumenCategorias.map((item) => {
              const porcentaje =
                totalPeriodo > 0
                  ? Math.round((item.importe / totalPeriodo) * 100)
                  : 0
              return (
                <div key={item.categoria} className="min-w-0">
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-medium text-slate-200">
                      {item.categoria}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">
                      {formatEuros(item.importe)} · {porcentaje} %
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-400"
                      style={{ width: porcentaje + '%' }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}
    </>
  )
}
