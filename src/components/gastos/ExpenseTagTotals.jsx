import { Hash } from 'lucide-react'
import { formatEuros } from '@/components/gastos/expense-format'

/**
 * Total de cada etiqueta en el periodo («#viaje-madrid · 312,40 €»). Tocar
 * una etiqueta filtra la lista por ella; tocarla otra vez quita el filtro.
 */
export default function ExpenseTagTotals({ totals, activeTag, onSelect }) {
  if (!totals.length) return null
  return (
    <section aria-labelledby="expense-tags-title" className="space-y-2">
      <h2
        id="expense-tags-title"
        className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400"
      >
        Por etiqueta
      </h2>
      <div className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {totals.map(({ tag, cents, count }) => {
          const active = activeTag === tag
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? '' : tag)}
              className={
                'finance-spring inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm transition ' +
                (active
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100'
                  : 'border-white/[0.08] bg-slate-900/60 text-slate-200 hover:border-white/20')
              }
            >
              <Hash className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span className="max-w-[10rem] truncate">{tag}</span>
              <span className="tabular-nums text-slate-400">
                {formatEuros(cents / 100)}
              </span>
              <span className="sr-only">
                {count === 1 ? 'en 1 gasto' : `en ${count} gastos`}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
