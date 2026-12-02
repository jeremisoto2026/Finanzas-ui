import { useEffect, useMemo, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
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
  const [movements, setMovements] = useState({ expenses: [], incomes: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [draftMonth, setDraftMonth] = useState(month)
  const [pickerYear, setPickerYear] = useState(monthParts(month).year)
  const [forecast, setForecast] = useState({ loading: true, accountsTotal: 0, pendingTotal: 0, budgetPlanned: 0, budgetSpent: 0, budgetRemaining: 0, fixedPending: 0, installmentPending: 0, debtPending: 0, additionalObligations: 0, error: '' })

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


  useEffect(() => {
    let cancelled = false
    async function loadForecast() {
      setForecast((current) => ({ ...current, loading: true, error: '' }))
      try {
        const paths = ['/api/cuentas', '/api/presupuestos', '/api/gastos', '/api/pagos-fijos', '/api/compras-cuotas', '/api/deudas']
        const responses = await Promise.all(paths.map((path) => fetch(path, { cache: 'no-store' })))
        if (responses.some((response) => !response.ok)) throw new Error('No se pudo calcular la previsión de cierre.')
        const [accounts, budgets, expenses, fixedPayments, installmentPlans, debts] = await Promise.all(responses.map((response) => response.json()))
        const result = calculateMonthForecast({ budgets, expenses, fixedPayments, installmentPlans, debts, month })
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
  }, [month])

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
                  label="Gastos del mes"
                  amount={euro(totals.expenses)}
                  description={'Gastos contabilizados · ' + monthLabel(month)}
                  icon={ArrowDownLeft}
                  tone="expense"
                  amountClass="text-white"
                />
                <MetricCard
                  label="Ingresos del mes"
                  amount={euro(totals.incomes)}
                  description={'Ingresos contabilizados · ' + monthLabel(month)}
                  icon={ArrowUpRight}
                  tone="income"
                  amountClass="text-white"
                />
                <MetricCard
                  label="Balance del mes"
                  amount={(totals.net > 0 ? '+' : '') + euro(totals.net)}
                  description="Ingresos menos gastos"
                  icon={Scale}
                  tone="balance"
                  amountClass={totals.net >= 0 ? 'text-emerald-300' : 'text-rose-300'}
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-slate-800/90 bg-slate-950/45 px-3.5 py-3 text-[11px] leading-5 text-slate-400">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <p>Los gastos contabilizados ya están reflejados en los saldos actuales y no se vuelven a restar. La previsión de cierre sí descuenta únicamente el gasto pendiente previsto para el mes seleccionado.</p>
              </div>
              <section className="overflow-hidden rounded-2xl border border-sky-400/20 bg-gradient-to-br from-sky-500/[0.09] via-slate-900/80 to-slate-950/90 p-4 sm:p-5" aria-label="Previsión de cierre del mes">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-sky-300/90">Previsión de cierre</p>
                    <p className="mt-1 text-xs leading-5 text-slate-400">Estimación para {monthLabel(month)}: saldo actual de tus cuentas menos el gasto que queda previsto para este mes.</p>
                  </div>
                  <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-2.5 py-1 text-[10px] font-semibold text-sky-200">Estimación</span>
                </div>
                {forecast.loading ? (
                  <div role="status" className="mt-4 flex items-center gap-2 text-sm text-slate-300"><RefreshCw className="h-4 w-4 animate-spin text-sky-300" /> Calculando el cierre del mes…</div>
                ) : forecast.error ? (
                  <p role="alert" className="mt-3 text-sm text-rose-300">{forecast.error}</p>
                ) : (
                  <>
                    <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums text-white">{euro(forecast.accountsTotal - forecast.pendingTotal)}</p>
                    <p className="mt-1 text-[11px] text-slate-400">Dinero estimado que quedaría al terminar el mes · EUR</p>
                    <div className="mt-4 grid gap-3 border-t border-slate-800/80 pt-3 sm:grid-cols-3">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Presupuesto pendiente</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">{euro(forecast.budgetRemaining)}</p>
                        <p className="text-[10px] text-slate-500">De {euro(forecast.budgetPlanned)} · gastado {euro(forecast.budgetSpent)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Pagos fijos, cuotas y deudas</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">{euro(forecast.fixedPending + forecast.installmentPending + forecast.debtPending)}</p>
                        <p className="text-[10px] text-slate-500">Solo vencimientos de este mes</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Gasto adicional no cubierto</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">{euro(forecast.additionalObligations)}</p>
                        <p className="text-[10px] text-slate-500">Sin duplicar lo presupuestado</p>
                      </div>
                    </div>
                    <p className="mt-3 text-[10px] leading-4 text-slate-500">Los gastos registrados ya están reflejados en tus saldos y no se descuentan otra vez. Las cuotas se cuentan únicamente si vencen en el mes seleccionado y siguen pendientes. No incluye ingresos futuros ni gastos imprevistos.</p>
                  </>
                )}
              </section>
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
