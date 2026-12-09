import { Skeleton } from '@/components/ui/Skeleton'
import { useTweenedNumber } from '@/hooks/useTweenedNumber'
import { apiFetch } from '@/lib/api'
import { useEffect, useMemo, useState } from 'react'
import { availableWidgetText, updateBalanceWidget } from '@/lib/native-widget'
import {
  AlertCircle,
  Banknote,
  ChevronRight,
  Loader2,
  Pencil,
  Save,
  X,
} from 'lucide-react'
import { fromCents, sumMoneyBy, toCents } from '@/lib/finance-core'
import { isCashAccount } from '@/lib/account-types'

const formatMoney = (amount, currency = 'EUR') =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency,
  }).format(Number(amount || 0))

// Muestra los céntimos atenuados para que la cifra principal se lea de un vistazo.
function MoneyFigure({ value }) {
  const text = String(value || '')
  const match = text.match(/^(.*?)(,\d{2})(\s*\S*)$/)
  if (!match) return text
  return (
    <>
      {match[1]}
      <span className="text-slate-400">
        {match[2]}
        {match[3]}
      </span>
    </>
  )
}

function accountInitials(name) {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) return '·'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

// Un color estable por cuenta para reconocerla de un vistazo.
function accountHue(name) {
  return (
    [...String(name || '')].reduce(
      (value, char) => (value * 31 + char.charCodeAt(0)) >>> 0,
      7,
    ) % 360
  )
}

function AccountBadge({ account }) {
  if (isCashAccount(account)) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-emerald-400/10 text-emerald-300">
        <Banknote className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </span>
    )
  }
  const hue = accountHue(account.name)
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-xs font-bold"
      style={{
        background: `hsl(${hue} 70% 60% / 0.14)`,
        color: `hsl(${hue} 80% 74%)`,
      }}
    >
      {accountInitials(account.name)}
    </span>
  )
}

/** La cifra principal pasa con suavidad a su nuevo valor cuando cambia. */
function TweenedMoneyFigure({ amount, currency }) {
  const shown = useTweenedNumber(amount)
  // Redondea a céntimos para que el formato no muestre decimales sueltos.
  const rounded = Number.isFinite(shown)
    ? Math.round(shown * 100) / 100
    : amount
  return <MoneyFigure value={formatMoney(rounded, currency)} />
}

export default function DineroDisponible({ children, onNavigate }) {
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

  const openAccountBalanceEditor = (account) => {
    setEditingAccount(account)
    setEditedBalance(String(account.balance ?? 0))
    setAccountFormError('')
    setAccountNotice('')
  }

  const saveAccountBalance = async (event) => {
    event.preventDefault()
    const balance = Number(editedBalance)
    if (
      editedBalance.trim() === '' ||
      !Number.isFinite(balance) ||
      Math.abs(balance) > 999999999999
    ) {
      setAccountFormError('Introduce un saldo numérico válido.')
      return
    }

    try {
      setSavingAccount(true)
      setAccountFormError('')
      const response = await apiFetch('/api/cuentas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: editingAccount.id, balance }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(
          result.error || 'No se pudo ajustar el saldo de la cuenta.',
        )
      setAccounts((current) =>
        current.map((item) => (item.id === result.id ? result : item)),
      )
      setEditingAccount(null)
      setAccountNotice(
        'Saldo actualizado. No se ha creado ningún ingreso ni gasto.',
      )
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
        const response = await apiFetch('/api/cuentas', { cache: 'no-store' })
        if (!response.ok)
          throw new Error('No se pudieron cargar los saldos bancarios.')
        const data = await response.json()
        if (!Array.isArray(data))
          throw new Error('La respuesta de cuentas no es válida.')
        if (!cancelled)
          setAccounts(data.filter((account) => account.isActive !== false))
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
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const loadReservations = async () => {
      try {
        const response = await apiFetch(
          '/api/compromisos?resource=reservations',
          { cache: 'no-store' },
        )
        if (!response.ok)
          throw new Error('No se pudieron cargar las reservas activas.')
        const data = await response.json()
        if (!Array.isArray(data))
          throw new Error('La respuesta de reservas no es válida.')
        if (!cancelled) {
          setReservations(data)
          setReservationsError('')
        }
      } catch (reservationError) {
        console.error('No se pudieron cargar las reservas:', reservationError)
        if (!cancelled) {
          setReservations([])
          setReservationsError(
            'No se pudo verificar el dinero reservado. Vuelve a cargar para consultar el dinero libre.',
          )
        }
      } finally {
        if (!cancelled) setReservationsLoading(false)
      }
    }
    loadReservations()
    return () => {
      cancelled = true
    }
  }, [])

  const totalsByCurrency = useMemo(
    () =>
      sumMoneyBy(
        accounts,
        (account) =>
          String(account.currencyCode || 'EUR')
            .trim()
            .toUpperCase(),
        (account) => account.balance || 0,
      ),
    [accounts],
  )

  const reservedByCurrency = useMemo(
    () =>
      sumMoneyBy(
        reservations.filter(
          (reservation) =>
            reservation.status === 'active' &&
            reservation.accountIsActive !== false,
        ),
        (reservation) =>
          String(reservation.currencyCode || 'EUR')
            .trim()
            .toUpperCase(),
        (reservation) => reservation.amount || 0,
      ),
    [reservations],
  )

  const availableByCurrency = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(totalsByCurrency).map(([currency, balance]) => [
          currency,
          fromCents(
            toCents(balance || 0) - toCents(reservedByCurrency[currency] || 0),
          ),
        ]),
      ),
    [totalsByCurrency, reservedByCurrency],
  )

  // El euro va primero: es la moneda principal de la app.
  const currencies = Object.keys(totalsByCurrency).sort((a, b) =>
    a === 'EUR' ? -1 : b === 'EUR' ? 1 : a.localeCompare(b),
  )
  const [mainCurrency, ...otherCurrencies] = currencies
  const widgetText =
    !loading &&
    !error &&
    !reservationsLoading &&
    !reservationsError &&
    mainCurrency
      ? availableWidgetText(accounts, reservations)
      : ''

  useEffect(() => {
    if (widgetText) void updateBalanceWidget(widgetText)
  }, [widgetText])

  let hero
  if (loading) {
    hero = (
      <div role="status" className="mt-2 space-y-3">
        <Skeleton className="h-11 w-56 rounded-xl" />
        <Skeleton className="h-3.5 w-44 rounded-full" />
        <span className="sr-only">Consultando saldos…</span>
      </div>
    )
  } else if (error) {
    hero = (
      <div
        role="alert"
        className="mt-3 rounded-xl border border-rose-400/20 bg-rose-500/[0.06] p-3 text-sm text-rose-200"
      >
        <p className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-2 text-xs font-medium text-emerald-300 underline underline-offset-4"
        >
          Volver a cargar
        </button>
      </div>
    )
  } else if (!mainCurrency) {
    hero = (
      <p className="mt-2 text-2xl font-semibold text-slate-100">Sin cuentas</p>
    )
  } else if (reservationsLoading) {
    hero = (
      <div className="mt-2.5 space-y-3" role="status">
        <span className="sr-only">Calculando tu dinero libre…</span>
        <div className="h-11 w-52 animate-pulse rounded-xl bg-slate-800" />
        <div className="h-3.5 w-64 max-w-full animate-pulse rounded-lg bg-slate-800/80" />
      </div>
    )
  } else if (reservationsError) {
    hero = (
      <p className="mt-3 text-sm font-medium text-rose-200">
        No podemos confirmar el dinero disponible
      </p>
    )
  } else {
    hero = (
      <>
        <p
          className={
            'mt-1.5 break-words text-[2.75rem] font-bold leading-none tracking-[-0.03em] tabular-nums ' +
            // En rojo solo si lo comprometido supera lo que hay: es un problema real.
            (Number(availableByCurrency[mainCurrency]) < 0
              ? 'text-rose-300'
              : 'text-slate-100')
          }
        >
          <TweenedMoneyFigure
            amount={availableByCurrency[mainCurrency]}
            currency={mainCurrency}
          />
        </p>
        <p className="mt-2.5 text-[13px] text-slate-400">
          <span className="font-semibold text-slate-100 tabular-nums">
            {formatMoney(totalsByCurrency[mainCurrency], mainCurrency)}
          </span>{' '}
          en cuentas ·{' '}
          <span className="font-semibold text-amber-300 tabular-nums">
            {formatMoney(reservedByCurrency[mainCurrency] || 0, mainCurrency)}
          </span>{' '}
          reservado
        </p>
        {otherCurrencies.map((currency) => (
          <p key={currency} className="mt-1 text-[13px] text-slate-400">
            También{' '}
            <span className="font-semibold text-slate-100 tabular-nums">
              {formatMoney(availableByCurrency[currency], currency)}
            </span>{' '}
            disponibles en {currency}
          </p>
        ))}
      </>
    )
  }

  return (
    <>
      <section aria-label="Dinero disponible">
        <p className="text-xs text-slate-400">Dinero disponible</p>
        {hero}
      </section>

      {children}

      {!loading && !error && (
        <section aria-labelledby="inicio-cuentas">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <h2
              id="inicio-cuentas"
              className="text-[15px] font-semibold text-slate-100"
            >
              Cuentas
            </h2>
            <button
              type="button"
              onClick={() => onNavigate?.('Cuentas')}
              className="inline-flex min-h-11 items-center text-[13px] font-medium text-emerald-400 hover:text-emerald-300"
            >
              Ver todas
            </button>
          </div>
          {accounts.length === 0 ? (
            <button
              type="button"
              onClick={() => onNavigate?.('Cuentas')}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-white/10 px-4 py-4 text-left text-sm text-slate-400"
            >
              Todavía no tienes cuentas. Añade la primera.
              <ChevronRight className="h-4 w-4 shrink-0" />
            </button>
          ) : (
            <div>
              {accounts.map((account, index) => {
                const negative = Number(account.balance || 0) < 0
                return (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => openAccountBalanceEditor(account)}
                    aria-label={`Ajustar saldo de ${account.name}`}
                    title={`Ajustar saldo de ${account.name}`}
                    className={
                      'group flex w-full min-w-0 items-center gap-3 py-3.5 text-left ' +
                      (index > 0 ? 'border-t border-white/[0.06]' : '')
                    }
                  >
                    <AccountBadge account={account} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-100">
                        {account.name}
                      </span>
                      <span className="block truncate text-xs text-slate-400">
                        {account.institution ||
                          (isCashAccount(account) ? 'Efectivo' : 'Cuenta')}
                      </span>
                    </span>
                    <span
                      className={
                        'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums ' +
                        (negative ? 'text-rose-300' : 'text-slate-100')
                      }
                    >
                      {formatMoney(account.balance, account.currencyCode)}
                    </span>
                    <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-slate-300" />
                  </button>
                )
              })}
            </div>
          )}
          {accountNotice && (
            <p
              role="status"
              className="mt-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-2 text-xs text-emerald-200"
            >
              {accountNotice}
            </p>
          )}
        </section>
      )}

      {editingAccount && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingAccount)
              setEditingAccount(null)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-balance-title"
            className="w-full max-w-md rounded-t-2xl border border-white/[0.08] bg-slate-900 p-5 sm:rounded-2xl"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3
                  id="account-balance-title"
                  className="text-lg font-semibold text-slate-100"
                >
                  Ajustar saldo disponible
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  {editingAccount.name}
                </p>
              </div>
              <button
                type="button"
                disabled={savingAccount}
                onClick={() => setEditingAccount(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveAccountBalance}>
              <label
                htmlFor="real-account-balance"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Saldo real actual ({editingAccount.currencyCode || 'EUR'})
              </label>
              <input
                id="real-account-balance"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={editedBalance}
                onChange={(event) => setEditedBalance(event.target.value)}
                autoFocus
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-3 text-lg font-semibold tabular-nums text-slate-100 outline-none focus:border-emerald-400"
              />
              <p className="mt-2 text-xs leading-5 text-slate-400">
                Este ajuste corrige el saldo base de la cuenta y conserva todos
                los movimientos históricos. No añade un gasto ni un ingreso
                ficticio.
              </p>
              {accountFormError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-rose-400/20 bg-rose-500/[0.06] p-3 text-sm text-rose-200"
                >
                  {accountFormError}
                </p>
              )}
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  disabled={savingAccount}
                  onClick={() => setEditingAccount(null)}
                  className="min-h-12 flex-1 rounded-xl border border-white/10 px-4 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:opacity-50"
                >
                  {savingAccount ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Guardar saldo
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
