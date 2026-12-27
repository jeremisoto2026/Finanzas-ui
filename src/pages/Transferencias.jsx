import EmptyState from '@/components/ui/EmptyState'
import { haptic, notifyError, notifySuccess } from '@/lib/feedback'
import { apiFetch } from '@/lib/api'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Banknote,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { isCashAccount, normalizeAccountType } from '@/lib/account-types'
import { fromCents, sumMoney, toCents } from '@/lib/finance-core'

function todayKey() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}
const ACCOUNT_TYPE_LABELS = {
  bank: 'Cuenta bancaria',
  cash: 'Efectivo',
  debit_card: 'Tarjeta de débito',
  credit_card: 'Tarjeta de crédito',
  digital_wallet: 'Monedero digital',
  savings: 'Ahorro',
  other: 'Otra cuenta',
}

function accountOptionLabel(account) {
  const name = String(account.name || 'Cuenta').trim()
  const typeLabel =
    ACCOUNT_TYPE_LABELS[normalizeAccountType(account.accountType)] || 'Cuenta'
  const currency = String(account.currencyCode || 'EUR').trim()
  const repeatedCashName =
    typeLabel === 'Efectivo' && name.toLocaleLowerCase('es-ES') === 'efectivo'
  return repeatedCashName
    ? `${name} · ${currency}`
    : `${name} · ${typeLabel} · ${currency}`
}

function money(value, currency) {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: currency || 'EUR',
  }).format(Number(value || 0))
}

const transferDateFormatter = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

/** Muestra «2026-12-08» como «8 dic 2026»; deja intacto cualquier otro formato. */
function formatTransferDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return value
  return transferDateFormatter.format(new Date(`${value}T00:00:00`))
}

export default function Transferencias() {
  const confirm = useConfirmationDialog()
  const [accounts, setAccounts] = useState([])
  const [transfers, setTransfers] = useState([])
  const [reservations, setReservations] = useState([])
  const [fromAccountId, setFromAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayKey())
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [accountsResponse, transfersResponse] = await Promise.all([
        apiFetch('/api/cuentas'),
        apiFetch('/api/cuentas?resource=transfers'),
      ])
      const [accountRows, transferRows] = await Promise.all([
        accountsResponse.json(),
        transfersResponse.json(),
      ])
      if (!accountsResponse.ok)
        throw new Error(
          accountRows.error || 'No se pudieron cargar las cuentas.',
        )
      if (!transfersResponse.ok)
        throw new Error(
          transferRows.error || 'No se pudieron cargar las transferencias.',
        )
      const active = (accountRows || []).filter(
        (account) => account.isActive !== false,
      )
      setAccounts(active)
      setTransfers(Array.isArray(transferRows) ? transferRows : [])
      // Las reservas solo sirven para avisar antes de enviar; si no cargan,
      // el servidor sigue comprobando el dinero libre al confirmar.
      apiFetch('/api/compromisos?resource=reservations', { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : []))
        .then((rows) => setReservations(Array.isArray(rows) ? rows : []))
        .catch(() => setReservations([]))
      setFromAccountId((current) =>
        active.some((account) => account.id === current)
          ? current
          : active[0]?.id || '',
      )
      setToAccountId((current) =>
        active.some((account) => account.id === current)
          ? current
          : active[1]?.id || '',
      )
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los datos.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const fromAccount = accounts.find((account) => account.id === fromAccountId)
  const hasActiveCashAccount = accounts.some(isCashAccount)
  const reservedCents = fromAccount
    ? toCents(
        sumMoney(
          reservations.filter(
            (reservation) =>
              reservation.status === 'active' &&
              reservation.accountId === fromAccount.id,
          ),
          (reservation) => reservation.amount || 0,
        ),
      )
    : 0
  const availableCents = fromAccount
    ? toCents(fromAccount.balance || 0) - reservedCents
    : 0
  const amountCents = Number(amount) > 0 ? toCents(amount) : 0
  const exceedsAvailable = Boolean(fromAccount) && amountCents > availableCents
  const availableText = fromAccount
    ? money(fromCents(Math.max(availableCents, 0)), fromAccount.currencyCode)
    : ''
  const compatibleDestinations = useMemo(
    () =>
      accounts.filter(
        (account) =>
          account.id !== fromAccountId &&
          String(account.currencyCode || 'EUR').trim() ===
            String(fromAccount?.currencyCode || 'EUR').trim(),
      ),
    [accounts, fromAccountId, fromAccount?.currencyCode],
  )

  useEffect(() => {
    if (!compatibleDestinations.some((account) => account.id === toAccountId))
      setToAccountId(compatibleDestinations[0]?.id || '')
  }, [compatibleDestinations, toAccountId])

  async function submit(event) {
    event.preventDefault()
    if (exceedsAvailable) {
      setError(
        'Solo puedes mover ' +
          availableText +
          ' de ' +
          fromAccount.name +
          (reservedCents > 0
            ? '. El resto está reservado: libera la reserva en «Reservas» si ya no la necesitas.'
            : '.'),
      )
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const response = await apiFetch('/api/cuentas?resource=transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromAccountId,
          toAccountId,
          amount: Number(amount),
          date,
          description,
          idempotencyKey: crypto.randomUUID(),
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(
          result.error || 'No se pudo registrar la transferencia.',
        )
      setAmount('')
      setDescription('')
      setNotice('Transferencia registrada. Los dos saldos se han actualizado.')
      notifySuccess('Transferencia registrada')
      await load()
    } catch (err) {
      notifyError()
      setError(err.message || 'No se pudo registrar la transferencia.')
    } finally {
      setSaving(false)
    }
  }

  async function cancelTransfer(transfer) {
    const approved = await confirm({
      title: '¿Anular esta transferencia?',
      description: `Se anularán conjuntamente los dos movimientos de ${money(transfer.amount, transfer.currencyCode)} entre ${transfer.fromAccount} y ${transfer.toAccount}. Los saldos de ambas cuentas se restaurarán automáticamente. Esta acción no se puede deshacer.`,
      confirmLabel: 'Anular transferencia',
      cancelLabel: 'Cancelar',
    })
    if (!approved) return
    setBusyId(transfer.id)
    setError('')
    setNotice('')
    try {
      const response = await apiFetch('/api/cuentas?resource=transfers', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: transfer.id }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo anular la transferencia.')
      setNotice('Transferencia anulada. Los saldos se han recalculado.')
      haptic('success')
      await load()
    } catch (err) {
      setError(err.message || 'No se pudo anular la transferencia.')
    } finally {
      setBusyId('')
    }
  }

  const fieldClass =
    'mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-3 text-slate-100 outline-none focus:border-emerald-400'
  const activeTransfers = transfers.filter(
    (transfer) => transfer.status !== 'cancelled',
  )

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 pb-8">
      <header className="flex items-start justify-between gap-3">
        <p className="max-w-xl text-[13px] leading-6 text-slate-400">
          Mueve dinero entre tus propias cuentas sin registrarlo como ingreso ni
          como gasto.
        </p>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label="Actualizar"
          title="Actualizar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={'h-4 w-4 ' + (loading ? 'animate-spin' : '')} />
        </button>
      </header>

      {notice && (
        <p
          role="status"
          className="finance-drop-in rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-200"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-400/20 bg-rose-500/[0.06] px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </p>
      )}
      {!loading && accounts.length > 0 && !hasActiveCashAccount && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-sm text-amber-100"
        >
          <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-semibold">
              No tienes una cuenta de efectivo activa
            </p>
            <p className="mt-1 text-xs leading-5 text-amber-100/75">
              Para transferir dinero desde o hacia efectivo, crea una cuenta de
              tipo «Efectivo» o reactívala en el apartado Cuentas. Aparecerá
              aquí automáticamente.
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={submit}
        className="space-y-4 rounded-2xl border border-white/[0.06] bg-slate-900 p-4 sm:p-5"
      >
        <h2 className="text-sm font-semibold text-slate-100">
          Nueva transferencia
        </h2>
        {accounts.length < 2 ? (
          <p className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-sm text-amber-200">
            Necesitas al menos dos cuentas activas para transferir dinero.
          </p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
              <label className="text-sm text-slate-300">
                Cuenta de origen
                <FinanceSelect
                  required
                  value={fromAccountId}
                  onChange={(event) => setFromAccountId(event.target.value)}
                  className="mt-1.5 w-full"
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {accountOptionLabel(account)}
                    </option>
                  ))}
                </FinanceSelect>
                {fromAccount && (
                  <span className="mt-1 block text-xs text-slate-400">
                    {reservedCents > 0 ? (
                      <>
                        Saldo{' '}
                        {money(fromAccount.balance, fromAccount.currencyCode)}
                        {' · '}
                        <span className="text-amber-300">
                          Reservado{' '}
                          {money(
                            fromCents(reservedCents),
                            fromAccount.currencyCode,
                          )}
                        </span>
                        {' · '}
                        <span className="font-semibold text-slate-200">
                          Disponible {availableText}
                        </span>
                      </>
                    ) : (
                      <>Disponible: {availableText}</>
                    )}
                  </span>
                )}
              </label>
              <label className="text-sm text-slate-300">
                Cuenta de destino
                <FinanceSelect
                  required
                  value={toAccountId}
                  onChange={(event) => setToAccountId(event.target.value)}
                  className="mt-1.5 w-full"
                >
                  {compatibleDestinations.map((account) => (
                    <option key={account.id} value={account.id}>
                      {accountOptionLabel(account)}
                    </option>
                  ))}
                </FinanceSelect>
              </label>
              <label className="text-sm text-slate-300">
                Importe
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0,00"
                  aria-invalid={exceedsAvailable || undefined}
                  aria-describedby={
                    exceedsAvailable ? 'transfer-amount-error' : undefined
                  }
                  className={
                    fieldClass +
                    ' text-lg font-semibold tabular-nums' +
                    (exceedsAvailable ? ' border-rose-400/70' : '')
                  }
                />
                {exceedsAvailable && (
                  <span
                    id="transfer-amount-error"
                    className="mt-1 block text-xs font-medium text-rose-300"
                  >
                    Supera lo disponible ({availableText})
                    {reservedCents > 0 ? ' porque hay dinero reservado.' : '.'}
                  </span>
                )}
              </label>
              <label className="text-sm text-slate-300">
                Fecha
                <FinanceDatePicker
                  required
                  max={todayKey()}
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className={fieldClass}
                  type="date"
                />
              </label>
              <label className="text-sm text-slate-300 md:col-span-2">
                Concepto (opcional)
                <input
                  maxLength={160}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Ej. Pasar dinero a Revolut"
                  className={fieldClass}
                />
              </label>
            </div>
            <p className="text-xs leading-5 text-slate-400">
              Solo se permiten transferencias entre cuentas de la misma moneda.
              El sistema comprobará el dinero libre de reservas antes de
              confirmar.
            </p>
            <button
              type="submit"
              disabled={
                saving ||
                !fromAccountId ||
                !toAccountId ||
                fromAccountId === toAccountId ||
                !compatibleDestinations.length ||
                exceedsAvailable
              }
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowLeftRight className="h-4 w-4" />
              )}
              {saving ? 'Registrando…' : 'Confirmar transferencia'}
            </button>
          </>
        )}
      </form>

      <section aria-label="Historial de transferencias">
        <div className="mb-2 flex items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-100">Historial</h2>
          <span className="text-xs text-slate-400">
            {activeTransfers.length}{' '}
            {activeTransfers.length === 1 ? 'transferencia' : 'transferencias'}
          </span>
        </div>
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : transfers.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="Todavía no hay transferencias"
            description="Cuando muevas dinero entre tus cuentas aparecerá aquí."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
            {transfers.map((transfer, index) => {
              const cancelled = transfer.status === 'cancelled'
              return (
                <article
                  key={transfer.id}
                  className={
                    'flex min-w-0 items-center gap-3 px-4 py-3.5 ' +
                    (index > 0 ? 'border-t border-white/[0.06]' : '')
                  }
                >
                  <span
                    className={
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' +
                      (cancelled
                        ? 'bg-slate-800/60 text-slate-400'
                        : 'bg-slate-800 text-slate-200')
                    }
                  >
                    <ArrowLeftRight
                      className="h-[18px] w-[18px]"
                      strokeWidth={1.8}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">
                      {transfer.fromAccount}{' '}
                      <span className="text-slate-400">→</span>{' '}
                      {transfer.toAccount}
                    </p>
                    <p className="truncate text-xs text-slate-400">
                      {formatTransferDate(transfer.date)}
                      {transfer.description ? ' · ' + transfer.description : ''}
                      {cancelled ? ' · Anulada' : ''}
                    </p>
                  </div>
                  <span
                    className={
                      'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums ' +
                      (cancelled
                        ? 'text-slate-400 line-through'
                        : 'text-slate-100')
                    }
                  >
                    {money(transfer.amount, transfer.currencyCode)}
                  </span>
                  {!cancelled && (
                    <button
                      type="button"
                      onClick={() => void cancelTransfer(transfer)}
                      disabled={busyId === transfer.id}
                      className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
                      aria-label="Anular transferencia"
                      title="Anular transferencia"
                    >
                      {busyId === transfer.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <XCircle className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </article>
              )
            })}
          </div>
        )}
        <p className="mt-3 text-xs text-slate-400">
          Las transferencias anuladas se conservan para mantener el historial.
        </p>
      </section>
    </section>
  )
}
