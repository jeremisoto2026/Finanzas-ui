import { apiFetch } from '@/lib/api'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Info,
  Receipt,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react'
import { localDateInputValue } from '@/lib/finance-core'
import { buildCalendarEvents } from '@/lib/calendar-events'

const money = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value) || 0)
const pad = (value) => String(value).padStart(2, '0')
const dateKey = (date) =>
  date.getFullYear() +
  '-' +
  pad(date.getMonth() + 1) +
  '-' +
  pad(date.getDate())

function parseDate(value) {
  if (!value) return null
  const raw = String(value).slice(0, 10)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (match)
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime())
    ? null
    : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
}

function formatDate(
  value,
  options = { day: 'numeric', month: 'long', year: 'numeric' },
) {
  const date = parseDate(value)
  return date ? date.toLocaleDateString('es-ES', options) : String(value || '')
}

export default function CalendarioFinanciero() {
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [data, setData] = useState({
    fixed: [],
    installments: [],
    expenses: [],
    budgets: [],
    accounts: [],
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [paymentDialog, setPaymentDialog] = useState(null)
  const [paymentError, setPaymentError] = useState('')
  const [savingPayment, setSavingPayment] = useState(false)

  const monthKey = month.getFullYear() + '-' + pad(month.getMonth() + 1)
  const monthStart = useMemo(
    () => new Date(month.getFullYear(), month.getMonth(), 1),
    [month],
  )
  const monthEnd = useMemo(
    () => new Date(month.getFullYear(), month.getMonth() + 1, 0),
    [month],
  )

  const load = async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const [fixedRes, installmentRes, expenseRes, budgetRes, accountRes] =
        await Promise.all([
          apiFetch('/api/pagos-fijos', { cache: 'no-store' }),
          apiFetch('/api/compras-cuotas', { cache: 'no-store' }),
          apiFetch('/api/gastos', { cache: 'no-store' }),
          apiFetch('/api/presupuestos', { cache: 'no-store' }),
          apiFetch('/api/cuentas', { cache: 'no-store' }),
        ])
      const requiredResponses = [
        fixedRes,
        installmentRes,
        expenseRes,
        budgetRes,
      ]
      const failed = requiredResponses.find((response) => !response.ok)
      if (failed)
        throw new Error('No se pudieron cargar todos los datos del calendario.')

      const [fixed, installments, expenses, budgets] = await Promise.all(
        requiredResponses.map((response) => response.json()),
      )
      const accountRows = accountRes.ok ? await accountRes.json() : []
      setData({
        fixed: Array.isArray(fixed) ? fixed : [],
        installments: Array.isArray(installments) ? installments : [],
        expenses: Array.isArray(expenses) ? expenses : [],
        budgets: Array.isArray(budgets) ? budgets : [],
        accounts: Array.isArray(accountRows)
          ? accountRows.filter(
              (account) =>
                account.currencyCode === 'EUR' && account.isActive !== false,
            )
          : [],
      })
      return true
    } catch (loadError) {
      setError(loadError.message || 'Error cargando el calendario.')
      return false
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const events = useMemo(
    () =>
      buildCalendarEvents(
        data.fixed,
        data.installments,
        data.expenses,
        monthStart,
        monthEnd,
      ),
    [data, monthStart, monthEnd],
  )
  const eventsByDate = useMemo(
    () =>
      events.reduce((map, event) => {
        map[event.date] = [...(map[event.date] || []), event]
        return map
      }, {}),
    [events],
  )
  const budgetRows = useMemo(
    () =>
      data.budgets
        .filter((item) => item.month === monthKey)
        .map((budget) => {
          const spent = data.expenses
            .filter((expense) => {
              const date = parseDate(expense.fecha)
              return (
                date &&
                date.getFullYear() === month.getFullYear() &&
                date.getMonth() === month.getMonth() &&
                (expense.categoria || 'Otros') === budget.category
              )
            })
            .reduce((sum, expense) => sum + (Number(expense.monto) || 0), 0)
          const limit = Number(budget.amount) || 0
          return {
            ...budget,
            spent,
            limit,
            percent: limit > 0 ? Math.min(100, (spent / limit) * 100) : 0,
          }
        }),
    [data, month, monthKey],
  )
  const days = useMemo(() => {
    const offset = (monthStart.getDay() + 6) % 7
    const count = monthEnd.getDate()
    const cells = Array.from({ length: offset }, () => null)
    for (let day = 1; day <= count; day += 1)
      cells.push(new Date(month.getFullYear(), month.getMonth(), day))
    while (cells.length % 7) cells.push(null)
    return cells
  }, [month, monthStart, monthEnd])

  const selectedEvents = eventsByDate[selectedDate] || []
  const monthName = month.toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  })
  const todayKey = dateKey(new Date())
  const paymentEvents = events.filter(
    (event) => event.type === 'fixed' || event.type === 'installment',
  )
  const pendingEvents = paymentEvents.filter(
    (event) => event.status === 'planned',
  )
  const paidEvents = paymentEvents.filter((event) => event.status === 'paid')
  const pendingTotal = pendingEvents.reduce(
    (sum, event) => sum + (Number(event.amount) || 0),
    0,
  )
  const typeStyles = {
    fixed: 'border-amber-500/25 bg-amber-500/[0.07]',
    installment: 'border-violet-500/25 bg-violet-500/[0.07]',
    expense: 'border-sky-500/25 bg-sky-500/[0.07]',
  }

  const availableExistingExpenses = useMemo(() => {
    if (!paymentDialog || paymentDialog.event.type !== 'installment') return []
    const linkedIds = new Set()
    data.fixed.forEach((payment) =>
      (payment.historialPagos || []).forEach((record) => {
        if (record.transactionId) linkedIds.add(String(record.transactionId))
      }),
    )
    data.installments.forEach((plan) =>
      (plan.historialCuotas || []).forEach((installment) => {
        if (installment.transactionId)
          linkedIds.add(String(installment.transactionId))
      }),
    )
    const targetCents = Math.round(Number(paymentDialog.event.amount) * 100)
    return data.expenses
      .filter(
        (expense) => Math.round(Number(expense.monto) * 100) === targetCents,
      )
      .filter((expense) => !linkedIds.has(String(expense.id)))
      .sort((a, b) =>
        String(b.fecha || '').localeCompare(String(a.fecha || '')),
      )
  }, [data, paymentDialog])

  const abrirPago = (event) => {
    if (!event.canPay && !event.needsLinking) return
    setPaymentError('')
    setNotice('')
    setPaymentDialog({
      event,
      mode:
        event.type === 'installment' && event.needsLinking
          ? 'existente'
          : 'nuevo',
      accountId: data.accounts[0]?.id || '',
      paidOn: localDateInputValue(),
      existingTransactionId: '',
    })
  }

  const registrarPago = async (event) => {
    event.preventDefault()
    if (!paymentDialog || savingPayment) return
    const {
      event: calendarEvent,
      mode,
      accountId,
      paidOn,
      existingTransactionId,
    } = paymentDialog
    if (mode === 'nuevo' && (!accountId || !paidOn)) {
      setPaymentError('Selecciona la cuenta y la fecha real del pago.')
      return
    }
    if (mode === 'existente' && !existingTransactionId) {
      setPaymentError('Selecciona el gasto que ya registraste para vincularlo.')
      return
    }

    setSavingPayment(true)
    setPaymentError('')
    try {
      let response
      if (calendarEvent.type === 'fixed') {
        response = await apiFetch('/api/pagos-fijos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'mark_paid',
            id: calendarEvent.fixedPaymentId,
            accountId,
            paidOn,
            periodKey: calendarEvent.periodKey,
          }),
        })
      } else {
        response = await apiFetch('/api/compras-cuotas', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'pay_installment',
            planId: calendarEvent.planId,
            installmentId: calendarEvent.installmentId,
            accountId: mode === 'nuevo' ? accountId : null,
            paidOn: mode === 'nuevo' ? paidOn : null,
            existingTransactionId:
              mode === 'existente' ? existingTransactionId : null,
          }),
        })
      }

      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo registrar el pago.')
      if (calendarEvent.type === 'installment' && !result.plan) {
        throw new Error(
          'El pago se ha enviado, pero no se pudo actualizar el calendario. Actualiza la pantalla para comprobarlo.',
        )
      }

      setPaymentDialog(null)
      const refreshed = await load(true)
      const message = result.alreadyRecorded
        ? 'Este pago ya estaba registrado. No se ha creado otro gasto.'
        : mode === 'existente'
          ? 'Gasto vinculado a la cuota. No se ha creado un cargo duplicado.'
          : 'Pago registrado: se añadió el gasto y se actualizó el saldo de la cuenta.'
      setNotice(
        message +
          (refreshed
            ? ''
            : ' Actualiza el calendario para comprobar los datos.'),
      )
    } catch (paymentSaveError) {
      setPaymentError(
        paymentSaveError.message || 'No se pudo registrar el pago.',
      )
    } finally {
      setSavingPayment(false)
    }
  }

  const availableForSelectedDate = selectedEvents.length > 0

  return (
    <section className="mx-auto w-full max-w-5xl space-y-5 pb-8">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="sr-only">Calendario financiero</h1>
          <p className="text-xs font-medium text-slate-400">
            Pendiente este mes
          </p>
          <p className="mt-1 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-slate-100">
            {money(pendingTotal)}
          </p>
          <p className="mt-2 text-[13px] text-slate-400">
            <span className="text-amber-300">
              {pendingEvents.length}{' '}
              {pendingEvents.length === 1 ? 'vencimiento' : 'vencimientos'}
            </span>
            {' · '}
            <span className="text-emerald-400">
              {paidEvents.length}{' '}
              {paidEvents.length === 1 ? 'pagado' : 'pagados'}
            </span>
            {' · '}
            {events.filter((event) => event.type === 'expense').length} gastos
            sueltos
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Actualizar"
          title="Actualizar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition hover:bg-slate-800 disabled:opacity-60"
        >
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-700/50 bg-rose-950/25 p-3 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-700/40 bg-emerald-950/25 p-3 text-sm text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(19rem,0.85fr)]">
        <div className="min-w-0 rounded-2xl border border-white/[0.06] bg-slate-900 p-3 sm:p-5">
          <div className="mb-5 flex items-center justify-between gap-3">
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() => {
                const next = new Date(
                  month.getFullYear(),
                  month.getMonth() - 1,
                  1,
                )
                setMonth(next)
                setSelectedDate(dateKey(next))
              }}
              className="rounded-xl border border-white/10 p-2 text-slate-300 transition hover:bg-slate-800"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="text-center">
              <h2 className="text-lg font-bold text-white first-letter:uppercase">
                {monthName}
              </h2>
            </div>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() => {
                const next = new Date(
                  month.getFullYear(),
                  month.getMonth() + 1,
                  1,
                )
                setMonth(next)
                setSelectedDate(dateKey(next))
              }}
              className="rounded-xl border border-white/10 p-2 text-slate-300 transition hover:bg-slate-800"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wide text-slate-400 sm:gap-1.5">
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((day) => (
              <div key={day} className="py-2">
                {day}
              </div>
            ))}
          </div>
          {loading ? (
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }, (_, index) => (
                <div
                  key={index}
                  className="h-20 animate-pulse rounded-xl bg-slate-800/70 sm:h-24"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {days.map((date, index) => {
                if (!date)
                  return (
                    <div
                      key={'empty-' + index}
                      className="min-h-20 rounded-xl bg-slate-950/25 sm:min-h-24"
                    />
                  )
                const key = dateKey(date)
                const dayEvents = eventsByDate[key] || []
                const active = selectedDate === key
                const hasPending = dayEvents.some(
                  (event) =>
                    (event.type === 'fixed' || event.type === 'installment') &&
                    event.status === 'planned',
                )
                const hasPaid = dayEvents.some(
                  (event) =>
                    (event.type === 'fixed' || event.type === 'installment') &&
                    event.status === 'paid',
                )
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedDate(key)
                      setPaymentError('')
                    }}
                    aria-pressed={active}
                    className={
                      'min-h-20 rounded-xl border p-1.5 text-left transition sm:min-h-24 sm:p-2 ' +
                      (active
                        ? 'border-emerald-400/80 bg-emerald-500/[0.10] '
                        : 'border-white/[0.06] bg-slate-950/35 hover:border-slate-600 hover:bg-slate-800/60')
                    }
                  >
                    <span
                      className={
                        'inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ' +
                        (key === todayKey
                          ? 'bg-emerald-500 text-white'
                          : active
                            ? 'bg-emerald-500/15 text-emerald-200'
                            : 'text-slate-300')
                      }
                    >
                      {date.getDate()}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1">
                      {dayEvents.slice(0, 4).map((item) => (
                        <span
                          key={item.id}
                          title={item.title}
                          className={
                            'h-1.5 w-1.5 rounded-full ' +
                            (item.status === 'paid'
                              ? 'bg-emerald-400'
                              : item.type === 'fixed'
                                ? 'bg-amber-400'
                                : item.type === 'installment'
                                  ? 'bg-violet-400'
                                  : 'bg-sky-400')
                          }
                        />
                      ))}
                      {dayEvents.length > 4 && (
                        <span className="text-[9px] text-slate-400">
                          +{dayEvents.length - 4}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 hidden truncate text-[9px] text-slate-400 sm:block">
                      {dayEvents.length ? dayEvents.length + ' evento(s)' : ''}
                    </span>
                    {hasPending && (
                      <span className="mt-1 hidden text-[9px] font-semibold text-amber-300 sm:block">
                        Pendiente
                      </span>
                    )}
                    {!hasPending && hasPaid && (
                      <span className="mt-1 hidden text-[9px] font-semibold text-emerald-300 sm:block">
                        Pagado
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-white/[0.06] pt-4 text-[10px] text-slate-400">
            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-amber-400" />
              Pago fijo
            </span>
            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-violet-400" />
              Cuota
            </span>
            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-sky-400" />
              Gasto
            </span>
            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-emerald-400" />
              Pagado
            </span>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4 ">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-400">
                  Agenda del día
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-white first-letter:uppercase">
                  {formatDate(selectedDate, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  }) || 'Eventos del día'}
                </h3>
              </div>
              <span className="rounded-lg border border-white/10 bg-slate-950/50 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                {selectedEvents.length}{' '}
                {selectedEvents.length === 1 ? 'evento' : 'eventos'}
              </span>
            </div>

            {loading ? (
              <p className="py-5 text-sm text-slate-400">Cargando eventos…</p>
            ) : !availableForSelectedDate ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-slate-950/25 px-4 py-7 text-center">
                <CalendarDays className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-300">
                  Día libre
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  No hay vencimientos ni movimientos para esta fecha.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedEvents.map((event) => {
                  const isPayment =
                    event.type === 'fixed' || event.type === 'installment'
                  const statusLabel = event.needsLinking
                    ? 'Falta contabilizar'
                    : event.status === 'paid'
                      ? isPayment
                        ? 'Pagado'
                        : 'Registrado'
                      : 'Pendiente'
                  return (
                    <article
                      key={event.id}
                      className={
                        'rounded-xl border p-3 ' + typeStyles[event.type]
                      }
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={
                            'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ' +
                            (event.status === 'paid'
                              ? 'bg-emerald-500/10 text-emerald-300'
                              : event.type === 'fixed'
                                ? 'bg-amber-500/10 text-amber-300'
                                : event.type === 'installment'
                                  ? 'bg-violet-500/10 text-violet-300'
                                  : 'bg-sky-500/10 text-sky-300')
                          }
                        >
                          {event.type === 'fixed' ? (
                            <Receipt className="h-4 w-4" />
                          ) : event.type === 'installment' ? (
                            <CreditCard className="h-4 w-4" />
                          ) : (
                            <Wallet className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 text-sm font-semibold leading-5 text-slate-100">
                              {event.title}
                            </p>
                            <p className="shrink-0 text-sm font-bold tabular-nums text-white">
                              {money(event.amount)}
                            </p>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={
                                'rounded-full px-2 py-0.5 font-semibold ' +
                                (event.needsLinking
                                  ? 'bg-amber-500/10 text-amber-300'
                                  : event.status === 'paid'
                                    ? 'bg-emerald-500/10 text-emerald-300'
                                    : 'bg-slate-800 text-slate-300')
                              }
                            >
                              {statusLabel}
                            </span>
                            <span className="text-slate-400">
                              {event.type === 'fixed'
                                ? 'Pago fijo'
                                : event.type === 'installment'
                                  ? 'Cuota'
                                  : 'Gasto'}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11px] leading-5 text-slate-400">
                            {event.detail}
                          </p>
                          {event.account && (
                            <p className="text-[10px] text-slate-400">
                              Cuenta: {event.account}
                            </p>
                          )}
                        </div>
                      </div>
                      {isPayment && event.canPay && (
                        <button
                          type="button"
                          onClick={() => abrirPago(event)}
                          className="mt-3 inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-3 py-2 text-xs font-semibold text-emerald-950 shadow-sm transition hover:bg-emerald-300"
                        >
                          <Check className="h-4 w-4" />
                          {event.needsLinking
                            ? 'Completar registro del pago'
                            : 'Marcar como pagado'}
                        </button>
                      )}
                      {isPayment &&
                        event.status === 'planned' &&
                        !event.canPay && (
                          <p className="mt-2 text-[10px] text-slate-400">
                            Este vencimiento es una previsión. Se habilitará
                            cuando corresponda.
                          </p>
                        )}
                    </article>
                  )
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Wallet className="h-4 w-4 text-sky-300" />
              Presupuestos de{' '}
              {month.toLocaleDateString('es-ES', { month: 'long' })}
            </h3>
            {budgetRows.length === 0 ? (
              <p className="text-xs text-slate-400">
                No hay presupuestos para este mes.
              </p>
            ) : (
              <div className="space-y-4">
                {budgetRows.map((budget) => (
                  <div key={budget.id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-200">
                        {budget.category}
                      </span>
                      <span className="shrink-0 tabular-nums text-slate-300">
                        {money(budget.spent)} / {money(budget.limit)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={
                          'h-full rounded-full ' +
                          (budget.percent >= 100
                            ? 'bg-rose-500'
                            : budget.percent >= 80
                              ? 'bg-amber-400'
                              : 'bg-emerald-500')
                        }
                        style={{ width: budget.percent + '%' }}
                      />
                    </div>
                    <div className="mt-1 text-right text-[10px] text-slate-400">
                      {(budget.limit > 0
                        ? (budget.spent / budget.limit) * 100
                        : 0
                      ).toFixed(0)}{' '}
                      % consumido
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      <p className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-slate-900 px-3.5 py-3 text-[11px] leading-5 text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        Al confirmar un pago se registra el gasto real y se actualiza el saldo.
        Las previsiones futuras no descuentan dinero hasta que confirmes el
        pago.
      </p>

      {paymentDialog && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 sm:p-5"
          role="presentation"
        >
          <form
            onSubmit={registrarPago}
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-payment-title"
            className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-4 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400">
                  {paymentDialog.event.type === 'fixed'
                    ? 'Confirmar pago fijo'
                    : 'Confirmar cuota'}
                </p>
                <h2
                  id="calendar-payment-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  {paymentDialog.event.title}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {money(paymentDialog.event.amount)} · Vencimiento{' '}
                  {formatDate(paymentDialog.event.date)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPaymentDialog(null)
                  setPaymentError('')
                }}
                className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {paymentDialog.event.needsLinking && (
              <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 p-3 text-xs leading-5 text-amber-200">
                Esta cuota figura como pagada, pero todavía no tiene un gasto
                vinculado. Comprueba si ya lo registraste para no descontarlo
                dos veces.
              </div>
            )}

            {paymentDialog.event.type === 'installment' && (
              <label className="block text-sm text-slate-300">
                Cómo quieres registrar el pago
                <FinanceSelect
                  value={paymentDialog.mode}
                  onChange={(event) =>
                    setPaymentDialog((current) => ({
                      ...current,
                      mode: event.target.value,
                      existingTransactionId: '',
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                >
                  <option value="nuevo">Crear un gasto nuevo</option>
                  <option value="existente">
                    Vincular un gasto ya registrado
                  </option>
                </FinanceSelect>
              </label>
            )}

            {paymentDialog.mode === 'nuevo' ? (
              <>
                <label className="block text-sm text-slate-300">
                  Cuenta desde la que se pagó
                  <FinanceSelect
                    required
                    value={paymentDialog.accountId}
                    onChange={(event) =>
                      setPaymentDialog((current) => ({
                        ...current,
                        accountId: event.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                  >
                    <option value="">Seleccionar cuenta</option>
                    {data.accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </FinanceSelect>
                </label>
                <label className="block text-sm text-slate-300">
                  Fecha real del pago
                  <FinanceDatePicker
                    required
                    value={paymentDialog.paidOn}
                    onChange={(event) =>
                      setPaymentDialog((current) => ({
                        ...current,
                        paidOn: event.target.value,
                      }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                    type="date"
                  />
                </label>
                {data.accounts.length === 0 && (
                  <p className="rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-xs leading-5 text-amber-200">
                    No tienes una cuenta activa en euros disponible. Activa o
                    crea una cuenta en Cuentas para poder registrar el pago.
                  </p>
                )}
                <p className="text-[11px] leading-5 text-slate-400">
                  Se creará un gasto real por el importe exacto y se actualizará
                  el saldo de la cuenta seleccionada.
                </p>
              </>
            ) : (
              <label className="block text-sm text-slate-300">
                Gasto ya registrado por el mismo importe
                <FinanceSelect
                  required
                  value={paymentDialog.existingTransactionId}
                  onChange={(event) =>
                    setPaymentDialog((current) => ({
                      ...current,
                      existingTransactionId: event.target.value,
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                >
                  <option value="">Seleccionar gasto existente</option>
                  {availableExistingExpenses.map((expense) => (
                    <option key={expense.id} value={expense.id}>
                      {expense.fecha} ·{' '}
                      {expense.concepto || expense.descripcion || 'Gasto'} ·{' '}
                      {expense.cuenta || 'Cuenta'} · {money(expense.monto)}
                    </option>
                  ))}
                </FinanceSelect>
                {availableExistingExpenses.length === 0 && (
                  <span className="mt-1.5 block text-xs text-amber-300">
                    No hay gastos libres por este importe. Cambia a «Crear un
                    gasto nuevo» solo si todavía no lo registraste.
                  </span>
                )}
                <span className="mt-1.5 block text-[11px] leading-5 text-slate-400">
                  El gasto quedará vinculado a esta cuota sin crear otro cargo
                  ni descontar otra vez el saldo.
                </span>
              </label>
            )}

            {paymentError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-700/50 bg-rose-950/25 p-3 text-xs text-rose-200"
              >
                {paymentError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setPaymentDialog(null)
                  setPaymentError('')
                }}
                className="min-h-10 rounded-xl bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  savingPayment ||
                  (paymentDialog.mode === 'nuevo' &&
                    data.accounts.length === 0) ||
                  (paymentDialog.mode === 'existente' &&
                    availableExistingExpenses.length === 0)
                }
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingPayment ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {savingPayment ? 'Registrando…' : 'Confirmar pago'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
