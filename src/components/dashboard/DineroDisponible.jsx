import { useEffect, useMemo, useState } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Wallet, RefreshCw, AlertCircle, Landmark, Pencil, X, Save, Loader2 } from 'lucide-react'
import { sumMoney, sumMoneyBy } from '@/lib/finance-core'
import { calculateMonthForecast } from '@/lib/dashboard-forecast'

const formatDate = (value) => value ? new Date(String(value).slice(0, 10) + 'T00:00:00').toLocaleDateString('es-ES') : null

const formatMoney = (amount, currency = 'EUR') => new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency,
}).format(Number(amount || 0))

export default function DineroDisponible({ selectedMonth }) {
  const [accounts, setAccounts] = useState([])
  const [reservations, setReservations] = useState([])
  const [reservationsLoading, setReservationsLoading] = useState(true)
  const [reservationsError, setReservationsError] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editingAccount, setEditingAccount] = useState(null)
  const [editedBalance, setEditedBalance] = useState('')
  const [savingAccount, setSavingAccount] = useState(false)
  const [accountFormError, setAccountFormError] = useState('')
  const [accountNotice, setAccountNotice] = useState('')
  const [budgetSummary, setBudgetSummary] = useState({ loading: true, month: '', planned: 0, spent: 0, remaining: 0 })
  const [monthForecast, setMonthForecast] = useState({ loading: true, month: '', budgetPlanned: 0, budgetSpent: 0, budgetRemaining: 0, fixedPending: 0, installmentPending: 0, debtPending: 0, additionalObligations: 0, pendingTotal: 0, error: '' })

  const openAccountBalanceEditor = (account) => {
    setEditingAccount(account)
    setEditedBalance(String(account.balance ?? 0))
    setAccountFormError('')
    setAccountNotice('')
  }

  const saveAccountBalance = async (event) => {
    event.preventDefault()
    const balance = Number(editedBalance)
    if (editedBalance.trim() === '' || !Number.isFinite(balance) || Math.abs(balance) > 999999999999) {
      setAccountFormError('Introduce un saldo numérico válido.')
      return
    }

    try {
      setSavingAccount(true)
      setAccountFormError('')
      const response = await fetch('/api/cuentas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: editingAccount.id, balance }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'No se pudo ajustar el saldo de la cuenta.')
      setAccounts((current) => current.map((item) => item.id === result.id ? result : item))
      setEditingAccount(null)
      setAccountNotice('Saldo actualizado. No se ha creado ningún ingreso ni gasto.')
    } catch (saveError) {
      setAccountFormError(saveError.message || 'No se pudo ajustar el saldo.')
    } finally {
      setSavingAccount(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    const loadAccounts = async () => {
      try {
        setLoading(true)
        setError('')
        const response = await fetch('/api/cuentas', { cache: 'no-store' })
        if (!response.ok) throw new Error('No se pudieron cargar los saldos bancarios.')
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error('La respuesta de cuentas no es válida.')
        if (!cancelled) setAccounts(data.filter((account) => account.isActive !== false))
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Error al cargar los saldos.')
          setAccounts([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadAccounts()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    const loadBudgetSummary = async () => {
      setBudgetSummary({ loading: true, month: '', planned: 0, spent: 0, remaining: 0 })
      try {
        const [budgetsResponse, expensesResponse] = await Promise.all([
          fetch('/api/presupuestos', { cache: 'no-store' }),
          fetch('/api/gastos', { cache: 'no-store' }),
        ])
        if (!budgetsResponse.ok || !expensesResponse.ok) throw new Error('No se pudo calcular el presupuesto.')
        const [budgets, expenses] = await Promise.all([budgetsResponse.json(), expensesResponse.json()])
        const targetMonth = selectedMonth || new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit',
        }).format(new Date()).slice(0, 7)
        const monthBudgets = (Array.isArray(budgets) ? budgets : [])
          .filter((item) => item.month === targetMonth)
        const spendForBudget = (budget) => sumMoney(
          (Array.isArray(expenses) ? expenses : []).filter((expense) =>
            expense.categoria === budget.category && String(expense.fecha || '').slice(0, 7) === targetMonth
          ),
          (expense) => expense.monto || 0
        )
        const planned = sumMoney(monthBudgets, (item) => item.amount || 0)
        const spent = sumMoney(monthBudgets, (item) => spendForBudget(item))
        const remaining = sumMoney(monthBudgets, (item) => Math.max(0, Number(item.amount || 0) - spendForBudget(item)))
        if (!cancelled) setBudgetSummary({
          loading: false,
          month: monthBudgets.length ? targetMonth : '',
          planned,
          spent,
          remaining,
        })
      } catch (reserveError) {
        if (!cancelled) setBudgetSummary({ loading: false, month: '', planned: 0, spent: 0, remaining: 0 })
        console.error('No se pudo calcular el estado del presupuesto:', reserveError)
      }
    }
    loadBudgetSummary()
    return () => { cancelled = true }
  }, [selectedMonth])


  useEffect(() => {
    let cancelled = false
    const loadMonthForecast = async () => {
      const currentMonth = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit',
      }).format(new Date()).slice(0, 7)
      setMonthForecast((current) => ({ ...current, loading: true, error: '' }))
      try {
        const paths = ['/api/presupuestos', '/api/gastos', '/api/pagos-fijos', '/api/compras-cuotas', '/api/deudas']
        const responses = await Promise.all(paths.map((path) => fetch(path, { cache: 'no-store' })))
        if (responses.some((response) => !response.ok)) throw new Error('No se pudo calcular la previsión de cierre.')
        const [budgets, expenses, fixedPayments, installmentPlans, debts] = await Promise.all(responses.map((response) => response.json()))
        const result = calculateMonthForecast({ budgets, expenses, fixedPayments, installmentPlans, debts, month: currentMonth })
        if (!cancelled) setMonthForecast({ ...result, loading: false, month: currentMonth, error: '' })
      } catch (forecastError) {
        if (!cancelled) setMonthForecast((current) => ({ ...current, loading: false, error: forecastError.message || 'No se pudo calcular la previsión.' }))
      }
    }
    loadMonthForecast()
    return () => { cancelled = true }
  }, [])
  useEffect(() => {
    let cancelled = false
    const loadReservations = async () => {
      try {
        const response = await fetch('/api/compromisos?resource=reservations', { cache: 'no-store' })
        if (!response.ok) throw new Error('No se pudieron cargar las reservas activas.')
        const data = await response.json()
        if (!Array.isArray(data)) throw new Error('La respuesta de reservas no es válida.')
        if (!cancelled) {
          setReservations(data)
          setReservationsError('')
        }
      } catch (reservationError) {
        console.error('No se pudieron cargar las reservas:', reservationError)
        if (!cancelled) {
          setReservations([])
          setReservationsError('No se pudo verificar el dinero reservado. Vuelve a cargar para consultar el dinero libre.')
        }
      } finally {
        if (!cancelled) setReservationsLoading(false)
      }
    }
    loadReservations()
    return () => { cancelled = true }
  }, [])

  const totalsByCurrency = useMemo(() => sumMoneyBy(
    accounts,
    (account) => String(account.currencyCode || 'EUR').trim().toUpperCase(),
    (account) => account.balance || 0
  ), [accounts])

  const reservedByCurrency = useMemo(() => sumMoneyBy(
    reservations.filter((reservation) => reservation.status === 'active' && reservation.accountIsActive !== false),
    (reservation) => String(reservation.currencyCode || 'EUR').trim().toUpperCase(),
    (reservation) => reservation.amount || 0
  ), [reservations])

  const availableByCurrency = useMemo(() => Object.fromEntries(
    Object.entries(totalsByCurrency).map(([currency, balance]) => [
      currency,
      Number((Number(balance || 0) - Number(reservedByCurrency[currency] || 0)).toFixed(2)),
    ])
  ), [totalsByCurrency, reservedByCurrency])

  return (
    <Card className="overflow-hidden rounded-[1.65rem] border border-slate-700/80 bg-[#0b1424] shadow-2xl shadow-black/20 ring-1 ring-white/[0.025]">
      <CardHeader className="mb-5 flex flex-col gap-3 border-b border-slate-800/90 bg-gradient-to-r from-emerald-950/35 via-slate-900/10 to-transparent px-5 pb-5 pt-5 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-3 shadow-lg shadow-emerald-950/30">
            <Wallet className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <CardTitle className="text-base font-bold tracking-tight text-white">Resumen de tu dinero</CardTitle>
            <p className="mt-0.5 text-xs text-slate-400">Disponible, reservado y saldo real de tus cuentas</p>
          </div>
        </div>
        {!loading && !error && (
          <span className="sm:ml-auto rounded-full border border-slate-700 bg-slate-950/50 px-3 py-1 text-xs text-slate-400">
            {accounts.length} {accounts.length === 1 ? 'cuenta' : 'cuentas'}
          </span>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex min-h-44 items-center justify-center gap-2 text-sm text-slate-400">
            <RefreshCw className="h-5 w-5 animate-spin text-emerald-400" />
            Consultando saldos…
          </div>
        ) : error ? (
          <div role="alert" className="rounded-xl border border-rose-800/50 bg-rose-950/20 p-4 text-sm text-rose-200">
            <div className="mb-3 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
            <button type="button" onClick={() => window.location.reload()} className="text-xs font-medium text-emerald-300 underline underline-offset-4">
              Volver a cargar
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <div className="relative isolate flex min-h-52 flex-col justify-center overflow-hidden rounded-[1.4rem] border border-emerald-400/20 bg-gradient-to-br from-emerald-950 via-[#0c2828] to-slate-950 p-6 shadow-xl shadow-emerald-950/20 sm:p-7">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7)]" />
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-200">Dinero disponible</p>
                </div>
                <p className="mt-2 max-w-md text-xs leading-5 text-emerald-100/65">Lo que tienes libre para gastar o utilizar. Ya se han restado tus reservas.</p>
                {Object.entries(availableByCurrency).length === 0 ? (
                  <p className="mt-4 text-2xl font-semibold text-white">Sin cuentas</p>
                ) : reservationsLoading ? (
                  <p className="mt-4 text-sm text-emerald-100/80">Calculando tu dinero libre…</p>
                ) : reservationsError ? (
                  <p className="mt-4 text-sm font-medium text-rose-200">No podemos confirmar el dinero disponible</p>
                ) : (
                  <div className="relative z-10 mt-3 space-y-3">
                    {Object.entries(availableByCurrency).map(([currency, amount]) => (
                      <div key={currency}>
                        <p className="text-4xl font-extrabold tracking-[-0.05em] text-white sm:text-5xl lg:text-[3.35rem]">{formatMoney(amount, currency)}</p>
                        <p className="mt-1 text-[11px] font-medium text-emerald-100/65">Disponible en {currency}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between px-1 pb-1">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">Detalle de cuentas</p>
                  <span className="text-[11px] text-slate-500">Saldo individual</span>
                </div>
                {accounts.length === 0 ? (
                  <div className="flex min-h-28 items-center justify-center rounded-xl border border-dashed border-slate-700 px-4 text-sm text-slate-500">
                    No hay cuentas configuradas.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {accounts.map((account) => (
                      <div key={account.id} className="min-w-0 rounded-2xl border border-slate-800/90 bg-slate-900/65 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-500/30 hover:bg-slate-900">
                        <div className="flex items-center gap-2">
                          <Landmark className="h-4 w-4 shrink-0 text-slate-500" />
                          <span className="min-w-0 truncate text-sm font-medium text-slate-200">{account.name}</span>
                          <button type="button" onClick={() => openAccountBalanceEditor(account)} className="ml-auto rounded-lg p-1.5 text-sky-300 transition hover:bg-slate-800" title={`Ajustar saldo de ${account.name}`} aria-label={`Ajustar saldo de ${account.name}`}><Pencil className="h-4 w-4" /></button>
                        </div>
                        <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-white">
                          {formatMoney(account.balance, account.currencyCode)}
                        </p>
                        <p className="mt-1 truncate text-[11px] text-slate-500">
                          {account.lastMovementOn
                            ? 'Último movimiento: ' + formatDate(account.lastMovementOn)
                            : 'Saldo inicial: ' + (formatDate(account.openingBalanceDate) || 'fecha no indicada')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid gap-3 border-t border-slate-800/90 pt-5 sm:grid-cols-2">
              <div className="rounded-2xl border border-slate-700/80 bg-slate-900/55 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-slate-400">Dinero total en tus cuentas</p>
                {Object.entries(totalsByCurrency).map(([currency, amount]) => <p key={currency} className="mt-2 text-2xl font-bold tabular-nums text-white">{formatMoney(amount, currency)}</p>)}
                <p className="mt-1 text-xs text-slate-500">Dinero registrado en tus bancos, antes de restar reservas.</p>
              </div>
              {budgetSummary.month && (
                <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/[0.09] to-slate-950/50 p-4 shadow-lg shadow-black/10">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-amber-300/80">Margen de presupuesto · {new Date(budgetSummary.month + '-01T00:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</p>
                  <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{formatMoney(budgetSummary.remaining)}</p>
                  <p className="mt-1 text-xs text-slate-400">Límite {formatMoney(budgetSummary.planned)} · Gastado {formatMoney(budgetSummary.spent)}. El importe pendiente se incluye en la previsión de cierre.</p>
                </div>
              )}

              <div className="rounded-2xl border border-sky-500/20 bg-gradient-to-br from-sky-500/[0.09] to-slate-950/60 p-4 shadow-lg shadow-black/10 sm:col-span-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-sky-300/90">Previsión de cierre · {monthForecast.month ? new Date(monthForecast.month + '-01T00:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : 'mes actual'}</p>
                    <p className="mt-1 text-xs text-slate-400">Saldo actual menos los gastos que todavía tienes previstos este mes.</p>
                  </div>
                  <span className="rounded-full border border-sky-400/20 bg-sky-400/10 px-2.5 py-1 text-[10px] font-semibold text-sky-200">Estimación</span>
                </div>
                {monthForecast.loading ? (
                  <p className="mt-4 text-sm text-slate-300">Calculando el cierre del mes…</p>
                ) : monthForecast.error ? (
                  <p role="alert" className="mt-3 text-sm text-rose-300">{monthForecast.error}</p>
                ) : (
                  <>
                    <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums text-white">{formatMoney(Number(totalsByCurrency.EUR || 0) - monthForecast.pendingTotal, 'EUR')}</p>
                    <p className="mt-1 text-[11px] text-slate-400">Dinero estimado que quedaría al terminar el mes · EUR</p>
                    <div className="mt-4 grid gap-2 border-t border-slate-800/80 pt-3 sm:grid-cols-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-slate-500">Presupuesto pendiente</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">{formatMoney(monthForecast.budgetRemaining)}</p>
                        <p className="text-[10px] text-slate-500">De {formatMoney(monthForecast.budgetPlanned)} · gastado {formatMoney(monthForecast.budgetSpent)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-slate-500">Pagos y cuotas</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">{formatMoney(monthForecast.fixedPending + monthForecast.installmentPending + monthForecast.debtPending)}</p>
                        <p className="text-[10px] text-slate-500">Puede estar cubierto por el presupuesto</p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase tracking-wide text-slate-500">Gasto futuro adicional</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-white">{formatMoney(monthForecast.additionalObligations)}</p>
                        <p className="text-[10px] text-slate-500">Solo lo que no cubre un presupuesto</p>
                      </div>
                    </div>
                    <p className="mt-3 text-[10px] leading-4 text-slate-500">Los gastos ya registrados no se descuentan otra vez. Si un pago fijo o una cuota pertenece a una categoría presupuestada, queda cubierto por el presupuesto y no se duplica. No incluye ingresos futuros ni gastos imprevistos. Las reposiciones pendientes no se descuentan porque son dinero por recibir.</p>
                  </>
                )}
              </div>
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-amber-300/80">Dinero reservado</p>
                {reservationsLoading ? (
                  <p className="mt-2 text-sm text-slate-300">Comprobando reservas…</p>
                ) : reservationsError ? (
                  <p className="mt-2 text-sm text-rose-300">No disponible</p>
                ) : Object.entries(reservedByCurrency).length ? Object.entries(reservedByCurrency).map(([currency, amount]) => (
                  <p key={currency} className="mt-2 text-2xl font-semibold tabular-nums text-white">{formatMoney(amount, currency)}</p>
                )) : <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{formatMoney(0)}</p>}
                <p className="mt-1 text-xs text-slate-400">{reservationsError || 'Dinero apartado manualmente; no es un gasto ni cambia el saldo bancario.'}</p>
              </div>
              
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-slate-800/80 bg-slate-950/35 px-4 py-3 text-xs leading-5 text-slate-400">
              <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
              <p>
                El disponible se calcula con los saldos actuales menos las reservas activas. Los gastos contabilizados ya están reflejados en las cuentas y no se restan otra vez. La previsión descuenta solo presupuestos pendientes y obligaciones futuras no cubiertas por esos presupuestos.
              </p>
            </div>
          </>
        )}
      </CardContent>

      {accountNotice && <p role="status" className="mt-3 rounded-lg border border-emerald-800/50 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-300">{accountNotice}</p>}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingAccount) setEditingAccount(null) }}>
          <section role="dialog" aria-modal="true" aria-labelledby="account-balance-title" className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 id="account-balance-title" className="text-lg font-semibold text-white">Ajustar saldo disponible</h3>
                <p className="mt-1 text-sm text-slate-400">{editingAccount.name}</p>
              </div>
              <button type="button" disabled={savingAccount} onClick={() => setEditingAccount(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 disabled:opacity-50" aria-label="Cerrar"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={saveAccountBalance}>
              <label htmlFor="real-account-balance" className="mb-2 block text-sm font-medium text-slate-300">Saldo real actual ({editingAccount.currencyCode || 'EUR'})</label>
              <input id="real-account-balance" type="number" inputMode="decimal" step="0.01" value={editedBalance} onChange={(event) => setEditedBalance(event.target.value)} autoFocus className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-lg font-semibold text-white outline-none focus:border-emerald-500" />
              <p className="mt-2 text-xs leading-5 text-slate-500">Este ajuste corrige el saldo base de la cuenta y conserva todos los movimientos históricos. No añade un gasto ni un ingreso ficticio.</p>
              {accountFormError && <p role="alert" className="mt-3 rounded-lg border border-rose-800/50 bg-rose-950/30 p-3 text-sm text-rose-200">{accountFormError}</p>}
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" disabled={savingAccount} onClick={() => setEditingAccount(null)} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50">Cancelar</button>
                <button type="submit" disabled={savingAccount} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">{savingAccount ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar saldo</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </Card>
  )
}
