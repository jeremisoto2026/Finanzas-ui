import { apiFetch, getGastos, getIngresos } from '@/lib/api'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { transactionQueryKeys } from '@/lib/transaction-queries'
import { Card, CardContent } from '@/components/ui/card'
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Scale,
  X,
} from 'lucide-react'
import { calculateMonthlySummary } from '@/lib/dashboard-monthly-summary'
import { calculateMonthForecast } from '@/lib/dashboard-forecast'

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

const euro = (value) => new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
}).format(Number(value || 0))

function monthParts(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value || ''))
  if (!match) return { year: new Date().getFullYear(), month: new Date().getMonth() + 1 }
  return { year: Number(match[1]), month: Number(match[2]) }
}

function monthValue(year, month) {
  return String(year) + '-' + String(month).padStart(2, '0')
}

function monthLabel(value) {
  const { year, month } = monthParts(value)
  return MONTHS[month - 1] + ' de ' + year
}

function MetricCard({ label, amount, description, icon: Icon, tone, amountClass }) {
  const tones = {
    expense: 'border-rose-400/15 bg-gradient-to-br from-rose-500/[0.09] via-slate-900/90 to-slate-950/90',
    income: 'border-emerald-400/20 bg-gradient-to-br from-emerald-500/[0.10] via-slate-900/90 to-slate-950/90',
    balance: 'border-sky-400/15 bg-gradient-to-br from-sky-500/[0.08] via-slate-900/90 to-slate-950/90',
  }
  const accents = {
    expense: 'text-rose-300 bg-rose-400/10 border-rose-300/10',
    income: 'text-emerald-300 bg-emerald-400/10 border-emerald-300/10',
    balance: 'text-sky-300 bg-sky-400/10 border-sky-300/10',
  }

  return (
    <article className={'relative min-w-0 overflow-hidden rounded-2xl border p-4 sm:p-[18px] ' + tones[tone]}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400 sm:text-[11px]">{label}</p>
        <span className={'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ' + accents[tone]}>
          <Icon className="h-[17px] w-[17px]" strokeWidth={1.9} />
        </span>
      </div>
      <p className={'mt-4 break-words text-[clamp(1.35rem,4vw,1.8rem)] font-bold leading-tight tracking-tight tabular-nums ' + amountClass}>
        {amount}
      </p>
      <p className="mt-2 text-[11px] leading-5 text-slate-500">{description}</p>
    </article>
  )
}

export default function ResumenMensual({ month, onMonthChange }) {
  const expensesQuery = useQuery({ queryKey: transactionQueryKeys.expenses, queryFn: ({ signal }) => getGastos({ signal }) })
  const incomesQuery = useQuery({ queryKey: transactionQueryKeys.incomes, queryFn: ({ signal }) => getIngresos({ signal }) })
  const movements = useMemo(() => ({
    expenses: Array.isArray(expensesQuery.data) ? expensesQuery.data : [],
    incomes: Array.isArray(incomesQuery.data) ? incomesQuery.data : [],
  }), [expensesQuery.data, incomesQuery.data])
  const loading = expensesQuery.isPending || incomesQuery.isPending
  const error = expensesQuery.error?.message || incomesQuery.error?.message || ''
  const [pickerOpen, setPickerOpen] = useState(false)
  const [draftMonth, setDraftMonth] = useState(month)
  const [pickerYear, setPickerYear] = useState(monthParts(month).year)
  const [forecast, setForecast] = useState({ loading: true, accountsTotal: 0, pendingTotal: 0, budgetPlanned: 0, budgetSpent: 0, budgetRemaining: 0, fixedPending: 0, installmentPending: 0, additionalObligations: 0, error: '' })
  const [breakdownOpen, setBreakdownOpen] = useState({ expenses: false, budget: false, fixed: false, installments: false })

  // Gastos e ingresos se leen desde la caché compartida con tablas y gráficos.


  useEffect(() => {
    let cancelled = false
    async function loadForecast() {
      setForecast((current) => ({ ...current, loading: true, error: '' }))
      try {
        const paths = ['/api/cuentas', '/api/presupuestos', '/api/pagos-fijos', '/api/compras-cuotas']
        const responses = await Promise.all(paths.map((path) => apiFetch(path, { cache: 'no-store' })))
        if (responses.some((response) => !response.ok)) throw new Error('No se pudo calcular la previsión de cierre.')
        const [accounts, budgets, fixedPayments, installmentPlans] = await Promise.all(responses.map((response) => response.json()))
        const result = calculateMonthForecast({ budgets, expenses: movements.expenses, fixedPayments, installmentPlans, month })
        const accountsTotal = (Array.isArray(accounts) ? accounts : [])
          .filter((account) => account.isActive !== false && String(account.currencyCode || 'EUR').toUpperCase() === 'EUR')
          .reduce((sum, account) => sum + Number(account.balance || 0), 0)
        if (!cancelled) setForecast({ ...result, loading: false, accountsTotal, error: '' })
      } catch (loadError) {
        if (!cancelled) setForecast((current) => ({ ...current, loading: false, error: loadError.message || 'No se pudo calcular la previsión.' }))
      }
    }
    loadForecast()
    return () => { cancelled = true }
  }, [month, movements.expenses])

  useEffect(() => {
    if (!pickerOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setPickerOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pickerOpen])

  const totals = useMemo(
    () => calculateMonthlySummary({ ...movements, month }),
    [movements, month]
  )

  const openPicker = () => {
    const current = monthParts(month)
    setDraftMonth(monthValue(current.year, current.month))
    setPickerYear(current.year)
    setPickerOpen(true)
  }

  const changeYear = (offset) => {
    const nextYear = pickerYear + offset
    setPickerYear(nextYear)
    setDraftMonth(monthValue(nextYear, monthParts(draftMonth).month))
  }

  const chooseMonth = (monthNumber) => {
    setDraftMonth(monthValue(pickerYear, monthNumber))
  }

  const applyMonth = () => {
    onMonthChange?.(draftMonth)
    setPickerOpen(false)
  }

  const currentMonth = monthValue(new Date().getFullYear(), new Date().getMonth() + 1)
  const projectedMonthTotal = totals.expenses + forecast.budgetRemaining + forecast.fixedPending + forecast.installmentPending
  const draftParts = monthParts(draftMonth)

  return (
    <>
      <Card className="overflow-hidden border border-slate-700/70 bg-[#0b1424] shadow-xl shadow-black/15">
        <div className="flex flex-col gap-4 border-b border-slate-800/90 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-[18px]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-300">
              <CalendarDays className="h-5 w-5" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.17em] text-emerald-400/80">Resumen financiero</p>
              <h3 className="mt-0.5 text-base font-semibold tracking-tight text-white sm:text-[17px]">Resumen del mes</h3>
              <p className="mt-0.5 text-xs capitalize text-slate-400">{monthLabel(month)}</p>
            </div>
          </div>

          <div className="w-full sm:w-auto">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500 sm:text-right">Mes consultado</p>
            <button
              type="button"
              aria-label={'Cambiar mes. Mes seleccionado: ' + monthLabel(month)}
              onClick={openPicker}
              className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-700/90 bg-slate-950/75 px-3.5 py-2.5 text-left shadow-inner shadow-black/10 transition hover:border-emerald-500/50 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 sm:min-w-[220px] sm:w-auto"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <CalendarDays className="h-4 w-4 shrink-0 text-emerald-300" />
                <span className="truncate text-sm font-semibold capitalize text-slate-100">{monthLabel(month)}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </button>
          </div>
        </div>

        <CardContent className="space-y-4 p-4 sm:p-5">
          {loading ? (
            <div role="status" className="flex min-h-32 items-center justify-center gap-2 text-sm text-slate-400">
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
              <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
                <MetricCard
                  label="Gastos registrados"
                  amount={euro(totals.expenses)}
                  description={'Dinero que ya ha salido de tus cuentas · ' + monthLabel(month)}
                  icon={ArrowDownLeft}
                  tone="expense"
                  amountClass="text-white"
                />
                <MetricCard
                  label="Ingresos totales del mes"
                  amount={euro(totals.incomes)}
                  description={'Ingresos registrados en todas las cuentas · ' + monthLabel(month)}
                  icon={ArrowUpRight}
                  tone="income"
                  amountClass="text-white"
                />
                <MetricCard
                  label="Dinero estimado al final del mes"
                  amount={forecast.loading ? 'Calculando…' : forecast.error ? 'No disponible' : euro(forecast.accountsTotal - forecast.pendingTotal)}
                  description={forecast.error || 'Saldo actual de tus cuentas menos los gastos que quedan por cubrir'}
                  icon={Scale}
                  tone="balance"
                  amountClass={forecast.error || (forecast.accountsTotal - forecast.pendingTotal) < 0 ? 'text-rose-300' : 'text-emerald-300'}
                />
              </div>
              {!forecast.loading && !forecast.error && (
                <section aria-label="Desglose del gasto y previsión del mes" className="rounded-2xl border border-slate-700/80 bg-slate-950/45 p-3 sm:p-4">
                  <div className="mb-4 overflow-hidden rounded-2xl border border-emerald-400/25 bg-gradient-to-br from-emerald-500/[0.14] via-slate-900/90 to-slate-950/95 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-300/90">Gasto total previsto del mes</p>
                        <p className="mt-2 break-words text-[clamp(1.9rem,6vw,2.5rem)] font-bold leading-tight tracking-tight text-white tabular-nums">{euro(projectedMonthTotal)}</p>
                        <p className="mt-1 text-[11px] leading-5 text-slate-400">Todo lo que ya has gastado más lo que todavía tienes previsto o pendiente de pagar.</p>
                      </div>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-300/20 bg-emerald-400/10 text-emerald-300">
                        <Scale className="h-5 w-5" strokeWidth={1.9} />
                      </span>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-emerald-300/15 pt-3 sm:grid-cols-4">
                      <div><p className="text-[9px] uppercase tracking-wide text-slate-500">Registrados</p><p className="mt-1 text-xs font-semibold text-rose-200 tabular-nums">{euro(totals.expenses)}</p></div>
                      <div><p className="text-[9px] uppercase tracking-wide text-slate-500">Presupuesto libre</p><p className="mt-1 text-xs font-semibold text-sky-200 tabular-nums">{euro(forecast.budgetRemaining)}</p></div>
                      <div><p className="text-[9px] uppercase tracking-wide text-slate-500">Pagos fijos</p><p className="mt-1 text-xs font-semibold text-amber-200 tabular-nums">{euro(forecast.fixedPending)}</p></div>
                      <div><p className="text-[9px] uppercase tracking-wide text-slate-500">Cuotas</p><p className="mt-1 text-xs font-semibold text-violet-200 tabular-nums">{euro(forecast.installmentPending)}</p></div>
                    </div>
                  </div>
                  <div className="mb-3">
                    <h4 className="text-sm font-semibold text-white">Desglose del mes</h4>
                    <p className="mt-1 text-[11px] leading-5 text-slate-400">Separamos lo que ya has gastado de lo que todavía tienes previsto o pendiente de pagar.</p>
                  </div>
                  <div className="space-y-2">
                    {[
                      { id: 'expenses', label: 'Gastos registrados', amount: totals.expenses, detail: 'Movimientos de gasto guardados durante este mes.', tone: 'text-rose-300' },
                      { id: 'budget', label: 'Presupuesto disponible', amount: forecast.budgetRemaining, detail: 'Dinero que aún no has consumido de tus presupuestos. No es un gasto ni una deuda.', tone: 'text-sky-300' },
                      { id: 'fixed', label: 'Pagos fijos pendientes', amount: forecast.fixedPending, detail: 'Vencimientos de pagos fijos que siguen pendientes este mes.', tone: 'text-amber-300' },
                      { id: 'installments', label: 'Cuotas pendientes', amount: forecast.installmentPending, detail: 'Cuotas de compras que todavía no figuran como pagadas.', tone: 'text-violet-300' },
                    ].map((item) => (
                      <div key={item.id} className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/55">
                        <button
                          type="button"
                          aria-expanded={Boolean(breakdownOpen[item.id])}
                          onClick={() => setBreakdownOpen((current) => ({ ...current, [item.id]: !current[item.id] }))}
                          className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-slate-800/60"
                        >
                          <span className="min-w-0">
                            <span className="block text-xs font-medium text-slate-200">{item.label}</span>
                            <span className="mt-0.5 block text-[10px] text-slate-500">{item.id === 'expenses' ? 'Ya contabilizado' : item.id === 'budget' ? 'Aún disponible' : 'Por pagar'}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className={'text-sm font-bold tabular-nums ' + item.tone}>{euro(item.amount)}</span>
                            <ChevronDown className={'h-4 w-4 text-slate-500 transition-transform ' + (breakdownOpen[item.id] ? 'rotate-180' : '')} />
                          </span>
                        </button>
                        {breakdownOpen[item.id] && (
                          <p className="border-t border-slate-800 px-3 py-2.5 text-[11px] leading-5 text-slate-400">{item.detail}</p>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-800 pt-3">
                    <span className="text-xs font-semibold text-slate-300">Compromisos pendientes</span>
                    <span className="text-sm font-bold tabular-nums text-amber-200">{euro(forecast.fixedPending + forecast.installmentPending)}</span>
                  </div>
                  <p className="mt-2 text-[10px] leading-5 text-slate-500">El total previsto reúne los cuatro importes mostrados arriba. El presupuesto disponible se mantiene separado de los compromisos pendientes: no es una deuda ni un pago adicional.</p>
                </section>
              )}
              <p className="text-center text-[11px] leading-relaxed text-slate-400">
                <span className="font-semibold text-slate-300">Previsión informativa:</span>{' '}
                Estos importes son estimaciones calculadas según tus movimientos, presupuestos y pagos previstos. El dinero final puede variar si realizas nuevos gastos, recibes ingresos o modificas tus compromisos. No representa un saldo bancario garantizado.
              </p>
              <p className="flex items-start justify-center gap-2 text-center text-[11px] leading-relaxed text-slate-400">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span><span className="font-semibold text-slate-300">Información sobre las deudas:</span>{' '}Las deudas que debes o que te deben no están incluidas en esta previsión ni en el cálculo del dinero estimado al final del mes.</span>
              </p>
              {forecast.loading && (
                <p role="status" className="text-center text-[11px] text-slate-500">Calculando los gastos pendientes del mes…</p>
              )}
              {forecast.error && (
                <p role="alert" className="text-center text-[11px] text-rose-300">{forecast.error}</p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {pickerOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4">
          <button
            type="button"
            aria-label="Cerrar selector de mes"
            onClick={() => setPickerOpen(false)}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="month-picker-title"
            className="relative z-10 w-full max-w-[390px] overflow-hidden rounded-t-[26px] border border-slate-700/90 bg-[#0b1424] shadow-2xl shadow-black/50 sm:rounded-[26px]"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.17em] text-emerald-400">Finanzas</p>
                <h3 id="month-picker-title" className="mt-1 text-lg font-semibold text-white">Seleccionar mes</h3>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setPickerOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-400 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              <div className="mb-4 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/65 px-3 py-2">
                <button
                  type="button"
                  aria-label="Año anterior"
                  onClick={() => changeYear(-1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="text-lg font-bold tabular-nums text-white">{pickerYear}</span>
                <button
                  type="button"
                  aria-label="Año siguiente"
                  onClick={() => changeYear(1)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {MONTHS.map((name, index) => {
                  const value = monthValue(pickerYear, index + 1)
                  const selected = draftMonth === value
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chooseMonth(index + 1)}
                      className={'min-h-11 rounded-xl border px-2 py-2 text-xs font-semibold capitalize transition ' + (
                        selected
                          ? 'border-emerald-400/60 bg-emerald-400/15 text-emerald-200 shadow-[inset_0_0_0_1px_rgba(52,211,153,0.12)]'
                          : 'border-slate-800 bg-slate-900/65 text-slate-300 hover:border-slate-600 hover:bg-slate-800'
                      )}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftMonth(currentMonth)
                    setPickerYear(monthParts(currentMonth).year)
                  }}
                  className="rounded-lg px-2 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-400/10"
                >
                  Mes actual
                </button>
                <span className="text-xs capitalize text-slate-500">{MONTHS[draftParts.month - 1]} {draftParts.year}</span>
              </div>
            </div>

            <div className="flex gap-2 border-t border-slate-800 bg-slate-950/35 p-4">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="min-h-11 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={applyMonth}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/25 transition hover:bg-emerald-400"
              >
                <Check className="h-4 w-4" />
                Aplicar mes
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
