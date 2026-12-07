import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Copy, TrendingUp } from 'lucide-react'
import { getGastos } from '@/lib/api'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import { toCents } from '@/lib/finance-core'
import { detectSpendingAnomalies } from '@/lib/spending-anomalies'
import { useDismissedIds } from '@/hooks/useDismissedIds'

const MAX_ALERTS = 3

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const shortDate = (value) =>
  new Intl.DateTimeFormat('es-ES', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`))

function todayInMadrid() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
}

function describe(alert) {
  if (alert.type === 'duplicate')
    return {
      Icon: Copy,
      title: 'Posible cargo duplicado',
      detail: `${alert.concepto} · ${euro(alert.monto)} dos veces (${shortDate(alert.fecha)})`,
    }
  return {
    Icon: TrendingUp,
    title: 'Gasto fuera de lo habitual',
    detail: `${alert.concepto} · ${euro(alert.monto)}, ${String(alert.veces).replace('.', ',')} veces lo normal en ${alert.categoria || 'su categoría'}`,
  }
}

/** Avisos de cargos duplicados o raros. No cambian nada: solo invitan a revisar. */
export default function AvisosGastos({ onNavigate }) {
  const [dismissed, dismiss] = useDismissedIds('finanzas:avisos-gastos')
  const expensesQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const expenses = Array.isArray(expensesQuery.data)
    ? expensesQuery.data
    : EMPTY_MOVEMENTS
  const alerts = useMemo(
    () =>
      detectSpendingAnomalies(expenses, {
        today: todayInMadrid(),
        dismissed,
      }).slice(0, MAX_ALERTS),
    [expenses, dismissed],
  )

  if (!alerts.length) return null

  const review = (alert) => {
    window.__finanzasPendingExpenseFocus = {
      merchant: alert.concepto,
      amountCents: toCents(alert.monto),
    }
    onNavigate?.('Gastos')
  }

  return (
    <section aria-labelledby="inicio-avisos">
      <h2
        id="inicio-avisos"
        className="mb-2 text-[15px] font-semibold text-slate-100"
      >
        Revisa estos gastos
      </h2>
      <div className="rounded-2xl border border-amber-400/15 bg-slate-900">
        {alerts.map((alert, index) => {
          const { Icon, title, detail } = describe(alert)
          return (
            <div
              key={alert.id}
              className={`flex items-start gap-3 px-4 py-3.5 ${index ? 'border-t border-white/[0.06]' : ''}`}
            >
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/10 text-amber-300">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">{title}</p>
                <p className="mt-0.5 text-xs leading-5 text-slate-400">
                  {detail}
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => review(alert)}
                    className="min-h-9 rounded-lg bg-white/[0.06] px-3 text-xs font-semibold text-slate-100 hover:bg-white/10"
                  >
                    Revisar
                  </button>
                  <button
                    type="button"
                    onClick={() => dismiss(alert.id)}
                    className="min-h-9 rounded-lg px-3 text-xs font-medium text-slate-400 hover:text-slate-200"
                  >
                    Está bien
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
