import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getGastos } from '@/lib/api'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import { fromCents, toCents } from '@/lib/finance-core'

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const MAX_ROWS = 5
const OPACITIES = [1, 0.75, 0.55, 0.4, 0.3]

export default function GastoPorCategoria({ month, onNavigate }) {
  const expensesQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const expenses = Array.isArray(expensesQuery.data)
    ? expensesQuery.data
    : EMPTY_MOVEMENTS

  const rows = useMemo(() => {
    const grouped = new Map()
    expenses.forEach((expense) => {
      if (String(expense.fecha || '').slice(0, 7) !== month) return
      const amount = Number(expense.monto)
      if (!Number.isFinite(amount) || amount <= 0) return
      const category =
        String(expense.categoria || 'Otros gastos').trim() || 'Otros gastos'
      grouped.set(category, (grouped.get(category) || 0) + toCents(amount))
    })
    const sorted = [...grouped.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'),
    )
    const totalCents = sorted.reduce((sum, [, cents]) => sum + cents, 0)
    return sorted.slice(0, MAX_ROWS).map(([name, cents]) => ({
      name,
      amount: fromCents(cents),
      percent: totalCents > 0 ? (cents / totalCents) * 100 : 0,
    }))
  }, [expenses, month])

  return (
    <section aria-labelledby="inicio-categorias">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="inicio-categorias"
          className="text-[15px] font-semibold text-slate-100"
        >
          Gasto por categoría
        </h2>
        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate?.('Gastos')}
            className="inline-flex min-h-11 items-center text-[13px] font-medium text-emerald-400 hover:text-emerald-300"
          >
            Ver gastos
          </button>
        )}
      </div>
      {expensesQuery.isPending ? (
        <div
          role="status"
          aria-label="Cargando categorías"
          className="mt-3 space-y-3"
        >
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-8 animate-pulse rounded-lg bg-slate-900"
            />
          ))}
        </div>
      ) : expensesQuery.error ? (
        <p role="alert" className="mt-2 text-sm text-rose-300">
          {expensesQuery.error.message || 'No se pudieron cargar los gastos.'}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-400">
          Todavía no hay gastos este mes.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3.5 text-[13px]">
          {rows.map((row, index) => (
            <li key={row.name}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-slate-100">
                  {row.name}
                </span>
                <span className="shrink-0 tabular-nums text-slate-400">
                  {euro(row.amount)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400"
                  style={{
                    width: Math.max(2, row.percent) + '%',
                    opacity: OPACITIES[index] ?? 0.3,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
