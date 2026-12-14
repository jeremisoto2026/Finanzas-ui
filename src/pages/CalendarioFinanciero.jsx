import { notifyError, notifySuccess } from '@/lib/feedback'
import { apiFetch } from '@/lib/api'
import CalendarMonthGrid from '@/components/calendario/CalendarMonthGrid'
import CalendarSidePanel from '@/components/calendario/CalendarSidePanel'
import CalendarPaymentDialog from '@/components/calendario/CalendarPaymentDialog'
import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, RefreshCw } from 'lucide-react'
import { localDateInputValue } from '@/lib/finance-core'
import { formatAmountInput, parsePaidAmount } from '@/lib/fixed-payment-amounts'
import { buildCalendarEvents } from '@/lib/calendar-events'
import {
  detectedKeyForEvent,
  useDetectedExpectedPayments,
} from '@/hooks/useDetectedExpectedPayments'
import {
  dateKey,
  money,
  pad,
  parseDate,
} from '@/components/calendario/calendar-format'

export default function CalendarioFinanciero({ onNavigate } = {}) {
  const { detected } = useDetectedExpectedPayments()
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

  // Un pago previsto cuyo cargo ya llegó en un aviso del banco se marca como
  // «Cargo detectado»: se confirma en Revisar para no crear un gasto doble.
  const events = useMemo(
    () =>
      buildCalendarEvents(
        data.fixed,
        data.installments,
        data.expenses,
        monthStart,
        monthEnd,
      ).map((event) => {
        const key = event.status === 'planned' && detectedKeyForEvent(event)
        return key && detected[key]
          ? { ...event, detectedCharge: detected[key] }
          : event
      }),
    [data, monthStart, monthEnd, detected],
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
      amount: event.type === 'fixed' ? formatAmountInput(event.amount) : '',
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
      amount,
    } = paymentDialog
    if (mode === 'nuevo' && (!accountId || !paidOn)) {
      setPaymentError('Selecciona la cuenta y la fecha real del pago.')
      return
    }
    const paidAmount =
      calendarEvent.type === 'fixed' ? parsePaidAmount(amount) : null
    if (calendarEvent.type === 'fixed' && paidAmount === null) {
      setPaymentError('Indica el importe que pagaste, mayor que cero.')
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
            amount: paidAmount,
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
      notifySuccess('Pago registrado')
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
      notifyError()
      setPaymentError(
        paymentSaveError.message || 'No se pudo registrar el pago.',
      )
    } finally {
      setSavingPayment(false)
    }
  }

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
        <CalendarMonthGrid
          month={month}
          setMonth={setMonth}
          monthName={monthName}
          days={days}
          eventsByDate={eventsByDate}
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          onSelectDay={(key) => {
            setSelectedDate(key)
            setPaymentError('')
          }}
          todayKey={todayKey}
          loading={loading}
        />

        <CalendarSidePanel
          month={month}
          selectedDate={selectedDate}
          selectedEvents={selectedEvents}
          budgetRows={budgetRows}
          loading={loading}
          abrirPago={abrirPago}
          onOpenReview={
            onNavigate ? () => onNavigate('Movimientos pendientes') : null
          }
        />
      </div>

      <p className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-slate-900 px-3.5 py-3 text-xs leading-5 text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        Al confirmar un pago se registra el gasto real y se actualiza el saldo.
        Las previsiones futuras no descuentan dinero hasta que confirmes el
        pago.
      </p>

      <CalendarPaymentDialog
        paymentDialog={paymentDialog}
        setPaymentDialog={setPaymentDialog}
        paymentError={paymentError}
        setPaymentError={setPaymentError}
        savingPayment={savingPayment}
        accounts={data.accounts}
        availableExistingExpenses={availableExistingExpenses}
        registrarPago={registrarPago}
      />
    </section>
  )
}
