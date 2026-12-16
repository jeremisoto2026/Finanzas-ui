import { apiFetch, getGastos, getIngresos } from '@/lib/api'
import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { transactionQueryKeys } from '@/lib/transaction-queries'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  X,
} from 'lucide-react'
import {
  calculateMonthlySummary,
  compareWithPreviousMonth,
} from '@/lib/dashboard-monthly-summary'
import {
  calculateMonthForecast,
  sumActiveReservations,
} from '@/lib/dashboard-forecast'
import { fromCents, sumMoney, toCents } from '@/lib/finance-core'
import { summarizeDebtsForMonth } from '@/lib/dashboard-debts'

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

function monthParts(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(value || ''))
  if (!match)
    return { year: new Date().getFullYear(), month: new Date().getMonth() + 1 }
  return { year: Number(match[1]), month: Number(match[2]) }
}

function monthValue(year, month) {
  return String(year) + '-' + String(month).padStart(2, '0')
}

function monthLabel(value) {
  const { year, month } = monthParts(value)
  return MONTHS[month - 1] + ' de ' + year
}

function Metric({ label, value, tone = 'text-slate-100' }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-slate-400">{label}</p>
      <p
        className={'mt-0.5 truncate text-sm font-semibold tabular-nums ' + tone}
      >
        {value}
      </p>
    </div>
  )
}

export default function ResumenMensual({ month, onMonthChange, onNavigate }) {
  const expensesQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const incomesQuery = useQuery({
    queryKey: transactionQueryKeys.incomes,
    queryFn: ({ signal }) => getIngresos({ signal }),
  })
  const movements = useMemo(
    () => ({
      expenses: Array.isArray(expensesQuery.data) ? expensesQuery.data : [],
      incomes: Array.isArray(incomesQuery.data) ? incomesQuery.data : [],
    }),
    [expensesQuery.data, incomesQuery.data],
  )
  const loading = expensesQuery.isPending || incomesQuery.isPending
  const error =
    expensesQuery.error?.message || incomesQuery.error?.message || ''
  const [pickerOpen, setPickerOpen] = useState(false)
  const [draftMonth, setDraftMonth] = useState(month)
  const [pickerYear, setPickerYear] = useState(monthParts(month).year)
  const [debts, setDebts] = useState({ loaded: false, rows: [] })
  const [reserved, setReserved] = useState(0)
  const [forecast, setForecast] = useState({
    loading: true,
    accountsTotal: 0,
    pendingTotal: 0,
    budgetPlanned: 0,
    budgetSpent: 0,
    budgetRemaining: 0,
    fixedPending: 0,
    installmentPending: 0,
    additionalObligations: 0,
    error: '',
  })

  // Gastos e ingresos se leen desde la caché compartida con tablas y gráficos.

  useEffect(() => {
    let cancelled = false
    async function loadForecast() {
      setForecast((current) => ({ ...current, loading: true, error: '' }))
      try {
        const paths = [
          '/api/cuentas',
          '/api/presupuestos',
          '/api/pagos-fijos',
          '/api/compras-cuotas',
        ]
        const responses = await Promise.all(
          paths.map((path) => apiFetch(path, { cache: 'no-store' })),
        )
        if (responses.some((response) => !response.ok))
          throw new Error('No se pudo calcular la previsión de cierre.')
        const [accounts, budgets, fixedPayments, installmentPlans] =
          await Promise.all(responses.map((response) => response.json()))
        const result = calculateMonthForecast({
          budgets,
          expenses: movements.expenses,
          fixedPayments,
          installmentPlans,
          month,
        })
        const accountsTotal = sumMoney(
          (Array.isArray(accounts) ? accounts : []).filter(
            (account) =>
              account.isActive !== false &&
              String(account.currencyCode || 'EUR').toUpperCase() === 'EUR',
          ),
          (account) => account.balance || 0,
        )
        if (!cancelled)
          setForecast({ ...result, loading: false, accountsTotal, error: '' })
      } catch (loadError) {
        if (!cancelled)
          setForecast((current) => ({
            ...current,
            loading: false,
            error: loadError.message || 'No se pudo calcular la previsión.',
          }))
      }
    }
    loadForecast()
    return () => {
      cancelled = true
    }
  }, [month, movements.expenses])

  // Las deudas son opcionales en la previsión: si fallan, la tarjeta sigue funcionando.
  useEffect(() => {
    let cancelled = false
    apiFetch('/api/deudas', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : []))
      .then((rows) => {
        if (!cancelled)
          setDebts({ loaded: true, rows: Array.isArray(rows) ? rows : [] })
      })
      .catch(() => {
        if (!cancelled) setDebts({ loaded: true, rows: [] })
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Las reservas y metas activas tampoco son dinero libre a fin de mes.
  // Si no se pueden cargar, la previsión sigue sin restarlas.
  useEffect(() => {
    let cancelled = false
    apiFetch('/api/compromisos?resource=reservations', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : []))
      .then((rows) => {
        if (!cancelled) setReserved(sumActiveReservations(rows, 'EUR'))
      })
      .catch(() => {
        if (!cancelled) setReserved(0)
      })
    return () => {
      cancelled = true
    }
  }, [])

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
    [movements, month],
  )
  const comparison = useMemo(
    () => compareWithPreviousMonth({ expenses: movements.expenses, month }),
    [movements.expenses, month],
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

  const now = new Date()
  const currentMonth = monthValue(now.getFullYear(), now.getMonth() + 1)
  const forecastReady = !forecast.loading && !forecast.error
  const commitments = sumMoney([
    forecast.fixedPending,
    forecast.installmentPending,
  ])
  const projectedMonthTotal = sumMoney([
    totals.expenses,
    forecast.budgetRemaining,
    forecast.fixedPending,
    forecast.installmentPending,
  ])
  const todayKey =
    monthValue(now.getFullYear(), now.getMonth() + 1) +
    '-' +
    String(now.getDate()).padStart(2, '0')
  const debtSummary = useMemo(
    () => summarizeDebtsForMonth(debts.rows, month, todayKey),
    [debts.rows, month, todayKey],
  )
  // «Debes» y lo reservado se restan del dinero estimado; «Te deben» no se suma hasta cobrarlo.
  const estimatedEnd = fromCents(
    toCents(forecast.accountsTotal || 0) -
      toCents(forecast.pendingTotal || 0) -
      toCents(debtSummary.payableDue) -
      toCents(reserved),
  )
  const showDatedDebts =
    debtSummary.payableCount > 0 ||
    debtSummary.receivableCount > 0 ||
    debtSummary.overdueCount > 0
  const showUndatedDebts =
    debtSummary.undatedPayableCount > 0 ||
    debtSummary.undatedReceivableCount > 0
  const showDebts = debts.loaded && (showDatedDebts || showUndatedDebts)
  const progress =
    projectedMonthTotal > 0
      ? Math.min(100, (totals.expenses / projectedMonthTotal) * 100)
      : 0
  const parts = monthParts(month)
  const draftParts = monthParts(draftMonth)
  const title =
    MONTHS[parts.month - 1] +
    (parts.year !== now.getFullYear() ? ' ' + parts.year : '')

  return (
    <>
      <section
        aria-label="Resumen del mes"
        className="rounded-2xl border border-white/[0.06] bg-slate-900 p-[18px]"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-slate-100 first-letter:uppercase">
            {title}
          </h2>
          <button
            type="button"
            aria-label={'Cambiar mes. Mes seleccionado: ' + monthLabel(month)}
            onClick={openPicker}
            className="-mr-1 inline-flex min-h-11 items-center px-1 text-[13px] font-medium text-slate-400 transition hover:text-slate-200"
          >
            Cambiar mes
          </button>
        </div>

        {loading ? (
          <div
            role="status"
            className="flex min-h-24 items-center justify-center gap-2 text-sm text-slate-400"
          >
            <RefreshCw className="h-4 w-4 animate-spin text-emerald-400" />
            Calculando tus movimientos…
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-2 flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-500/[0.06] p-3 text-sm text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : (
          <>
            <p className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.02em] tabular-nums text-slate-100">
              {euro(totals.expenses)}{' '}
              <span className="text-sm font-medium tracking-normal text-slate-400">
                {forecastReady
                  ? 'de ' + euro(projectedMonthTotal) + ' previstos'
                  : 'gastados'}
              </span>
            </p>
            {comparison && (
              <p
                className={
                  'mt-1 text-xs font-medium ' +
                  (comparison.changePercent > 0
                    ? 'text-amber-300'
                    : 'text-emerald-300')
                }
              >
                {comparison.changePercent === 0
                  ? 'Igual que'
                  : (comparison.changePercent > 0 ? '▲ ' : '▼ ') +
                    Math.abs(comparison.changePercent) +
                    ' % ' +
                    (comparison.changePercent > 0
                      ? 'más que'
                      : 'menos que')}{' '}
                en {MONTHS[monthParts(comparison.previousMonth).month - 1]}
                {comparison.partial ? ' a estas alturas' : ''}
              </p>
            )}
            <div
              role="progressbar"
              aria-label="Gasto del mes respecto a lo previsto"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
              className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-slate-800"
            >
              <div
                className="h-full rounded-full bg-emerald-400"
                style={{ width: (forecastReady ? progress : 0) + '%' }}
              />
            </div>

            {forecast.loading ? (
              <p role="status" className="mt-4 text-xs text-slate-400">
                Calculando los gastos pendientes del mes…
              </p>
            ) : forecast.error ? (
              <p role="alert" className="mt-4 text-xs text-rose-300">
                {forecast.error}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
                <Metric
                  label="Presupuesto libre"
                  value={euro(forecast.budgetRemaining)}
                />
                <Metric
                  label="Pagos fijos"
                  value={euro(forecast.fixedPending)}
                />
                <Metric
                  label="Cuotas"
                  value={euro(forecast.installmentPending)}
                />
                <Metric label="Compromisos" value={euro(commitments)} />
              </div>
            )}

            {showDebts && (
              <div className="mt-4 border-t border-white/[0.06] pt-3">
                {showDatedDebts && (
                  <>
                    <div className="grid grid-cols-2 gap-x-4">
                      <Metric
                        label="Debes este mes"
                        value={euro(debtSummary.payableDue)}
                      />
                      <Metric
                        label="Te deben este mes"
                        value={euro(debtSummary.receivableDue)}
                        tone={
                          debtSummary.receivableDue > 0
                            ? 'text-emerald-400'
                            : 'text-slate-100'
                        }
                      />
                    </div>
                    {debtSummary.overdueCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onNavigate?.('Deudas')}
                        className="mt-3 flex w-full items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5 text-left text-xs text-amber-200 transition-colors hover:bg-amber-400/[0.1]"
                      >
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                        <span className="min-w-0 flex-1">
                          {debtSummary.overdueCount === 1
                            ? 'Tienes 1 deuda vencida sin saldar'
                            : 'Tienes ' +
                              debtSummary.overdueCount +
                              ' deudas vencidas sin saldar'}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-amber-300" />
                      </button>
                    )}
                    <p className="mt-2 text-xs leading-4 text-slate-400">
                      Lo que debes se resta del estimado; lo que te deben no se
                      suma hasta que lo cobres.
                    </p>
                  </>
                )}
                {showUndatedDebts && (
                  <button
                    type="button"
                    onClick={() => onNavigate?.('Deudas')}
                    className={
                      'flex w-full items-center gap-3 rounded-xl bg-slate-800/60 px-3 py-2.5 text-left transition-colors hover:bg-slate-800 ' +
                      (showDatedDebts ? 'mt-3' : '')
                    }
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-slate-400">
                        Sin fecha de vencimiento · no incluidas en la previsión
                      </span>
                      <span className="mt-0.5 block text-[13px] text-slate-200">
                        {debtSummary.undatedPayableCount > 0 && (
                          <>
                            Debes{' '}
                            <span className="font-semibold tabular-nums text-slate-100">
                              {euro(debtSummary.undatedPayable)}
                            </span>
                          </>
                        )}
                        {debtSummary.undatedPayableCount > 0 &&
                          debtSummary.undatedReceivableCount > 0 &&
                          ' · '}
                        {debtSummary.undatedReceivableCount > 0 && (
                          <>
                            Te deben{' '}
                            <span className="font-semibold tabular-nums text-emerald-400">
                              {euro(debtSummary.undatedReceivable)}
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                )}
              </div>
            )}

            {reserved > 0 && (
              <div className="mt-4 border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={() => onNavigate?.('Reservas')}
                  className="flex w-full items-center gap-3 rounded-xl bg-slate-800/60 px-3 py-2.5 text-left transition-colors hover:bg-slate-800"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-slate-400">
                      Reservado en reservas y metas
                    </span>
                    <span className="mt-0.5 block text-[13px] font-semibold tabular-nums text-amber-300">
                      {euro(reserved)}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
                <p className="mt-2 text-xs leading-4 text-slate-400">
                  Se resta del estimado porque ese dinero ya tiene destino. Si
                  algo ya es un pago fijo, no hace falta reservarlo.
                </p>
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-x-4 border-t border-white/[0.06] pt-3">
              <Metric
                label="Ingresos del mes"
                value={'+' + euro(totals.incomes)}
                tone="text-emerald-400"
              />
              <Metric
                label="Estimado a fin de mes"
                value={forecastReady ? euro(estimatedEnd) : '—'}
                tone={
                  forecastReady && estimatedEnd < 0
                    ? 'text-rose-300'
                    : 'text-slate-100'
                }
              />
            </div>
          </>
        )}
      </section>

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
            className="relative z-10 w-full max-w-[390px] overflow-hidden rounded-t-2xl border border-white/[0.08] bg-slate-900 sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
              <h3
                id="month-picker-title"
                className="text-lg font-semibold text-slate-100"
              >
                Seleccionar mes
              </h3>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setPickerOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              <div className="mb-4 flex items-center justify-between rounded-xl bg-slate-950 px-2 py-1.5">
                <button
                  type="button"
                  aria-label="Año anterior"
                  onClick={() => changeYear(-1)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="text-lg font-bold tabular-nums text-slate-100">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  aria-label="Año siguiente"
                  onClick={() => changeYear(1)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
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
                      className={
                        'min-h-11 rounded-xl px-2 py-2 text-xs font-semibold transition first-letter:uppercase ' +
                        (selected
                          ? 'bg-emerald-400 text-emerald-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700')
                      }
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
                  className="min-h-11 rounded-lg px-2 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-400/10"
                >
                  Mes actual
                </button>
                <span className="text-xs text-slate-400 first-letter:uppercase">
                  {MONTHS[draftParts.month - 1]} {draftParts.year}
                </span>
              </div>
            </div>

            <div className="flex gap-2 border-t border-white/[0.06] p-4">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="min-h-12 flex-1 rounded-xl border border-white/10 px-4 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={applyMonth}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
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
