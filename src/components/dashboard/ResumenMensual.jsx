import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, ArrowDownLeft, ArrowUpRight, CalendarDays, RefreshCw, Scale } from 'lucide-react'
import { calculateMonthlySummary } from '@/lib/dashboard-monthly-summary'

const euro = (value) => new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
}).format(Number(value || 0))

function monthLabel(value) {
  if (!/^\\d{4}-\\d{2}$/.test(String(value || ''))) return 'Selecciona un mes'
  return new Date(value + '-01T12:00:00').toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  })
}

export default function ResumenMensual({ month, onMonthChange }) {
  const [movements, setMovements] = useState({ expenses: [], incomes: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadMovements() {
      setLoading(true)
      setError('')
      try {
        const [expensesResponse, incomesResponse] = await Promise.all([
          fetch('/api/gastos', { cache: 'no-store' }),
          fetch('/api/ingresos', { cache: 'no-store' }),
        ])
        if (!expensesResponse.ok || !incomesResponse.ok) {
          throw new Error('No se pudieron cargar los movimientos del mes.')
        }

        const [expenses, incomes] = await Promise.all([
          expensesResponse.json(),
          incomesResponse.json(),
        ])
        if (!Array.isArray(expenses) || !Array.isArray(incomes)) {
          throw new Error('La respuesta de movimientos no es válida.')
        }
        if (!cancelled) setMovements({ expenses, incomes })
      } catch (loadError) {
        if (!cancelled) {
          setMovements({ expenses: [], incomes: [] })
          setError(loadError.message || 'No se pudo cargar el resumen mensual.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadMovements()
    return () => { cancelled = true }
  }, [])

  const totals = useMemo(
    () => calculateMonthlySummary({ ...movements, month }),
    [movements, month]
  )
  const label = monthLabel(month)

  return (
    <Card className="overflow-hidden border border-slate-700/80 bg-[#0b1424] shadow-xl shadow-black/15">
      <CardHeader className="flex flex-col gap-3 border-b border-slate-800/90 px-4 pb-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          <span className="rounded-xl border border-sky-400/15 bg-sky-400/[0.08] p-2.5 text-sky-300">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div>
            <CardTitle className="text-base font-semibold text-white">Resumen del mes</CardTitle>
            <p className="mt-0.5 text-xs capitalize text-slate-400">{label}</p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-400">
          <span>Mes</span>
          <input
            aria-label="Seleccionar mes del resumen financiero"
            type="month"
            value={month || ''}
            onChange={(event) => onMonthChange?.(event.target.value)}
            className="min-h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-slate-100 outline-none transition focus:border-emerald-500"
          />
        </label>
      </CardHeader>

      <CardContent className="space-y-4 p-4 sm:p-5">
        {loading ? (
          <div role="status" className="flex min-h-28 items-center justify-center gap-2 text-sm text-slate-400">
            <RefreshCw className="h-4 w-4 animate-spin text-emerald-400" />
            Calculando tus movimientos…
          </div>
        ) : error ? (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-800/50 bg-rose-950/20 p-3 text-sm text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <article className="rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-4">
                <div className="flex items-center gap-2 text-rose-300">
                  <ArrowDownLeft className="h-4 w-4" />
                  <p className="text-xs font-semibold uppercase tracking-wide">Gastos del mes</p>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-white">{euro(totals.expenses)}</p>
                <p className="mt-1 text-[11px] text-slate-400">Gastos contabilizados en {label.toLocaleLowerCase('es-ES')}</p>
              </article>

              <article className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                <div className="flex items-center gap-2 text-emerald-300">
                  <ArrowUpRight className="h-4 w-4" />
                  <p className="text-xs font-semibold uppercase tracking-wide">Ingresos del mes</p>
                </div>
                <p className="mt-3 text-2xl font-bold tabular-nums text-white">{euro(totals.incomes)}</p>
                <p className="mt-1 text-[11px] text-slate-400">Ingresos contabilizados en el mes</p>
              </article>

              <article className="rounded-xl border border-slate-700/80 bg-slate-900/65 p-4">
                <div className="flex items-center gap-2 text-sky-300">
                  <Scale className="h-4 w-4" />
                  <p className="text-xs font-semibold uppercase tracking-wide">Balance del mes</p>
                </div>
                <p className={'mt-3 text-2xl font-bold tabular-nums ' + (totals.net >= 0 ? 'text-emerald-300' : 'text-rose-300')}>
                  {totals.net > 0 ? '+' : ''}{euro(totals.net)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Ingresos menos gastos</p>
              </article>
            </div>

            <p className="rounded-lg border border-slate-800/80 bg-slate-950/35 px-3 py-2.5 text-[11px] leading-5 text-slate-400">
              El gasto mensual es informativo: esos cargos ya están reflejados en los saldos actuales y no se vuelven a restar del dinero disponible.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
