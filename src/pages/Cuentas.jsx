import TweenedEuros from '@/components/ui/TweenedEuros'
import { apiFetch } from '@/lib/api'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Banknote,
  Check,
  ChevronRight,
  CreditCard,
  Landmark,
  Loader2,
  PiggyBank,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { useScrollToForm } from '@/lib/useScrollToForm'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { normalizeAccountType } from '@/lib/account-types'
import { sumMoney } from '@/lib/finance-core'

const ACCOUNT_TYPES = [
  { value: 'bank', label: 'Cuenta bancaria', icon: Landmark },
  { value: 'cash', label: 'Efectivo', icon: Banknote },
  { value: 'debit_card', label: 'Tarjeta de débito', icon: CreditCard },
  { value: 'credit_card', label: 'Tarjeta de crédito', icon: CreditCard },
  { value: 'digital_wallet', label: 'Monedero digital', icon: Smartphone },
  { value: 'savings', label: 'Ahorro', icon: PiggyBank },
  { value: 'other', label: 'Otra cuenta', icon: Wallet },
]

const todayInSpain = () =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

const emptyForm = () => ({
  name: '',
  institution: '',
  accountType: 'bank',
  currencyCode: 'EUR',
  openingBalance: '0',
  openingBalanceDate: todayInSpain(),
})

const formatMoney = (value, currency = 'EUR') =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency,
  }).format(Number(value || 0))

const formatDate = (value) =>
  value
    ? new Date(String(value).slice(0, 10) + 'T00:00:00').toLocaleDateString(
        'es-ES',
        { day: 'numeric', month: 'short' },
      )
    : 'Sin movimientos'

function AccountRow({ account, onEdit, onToggleActive, busyId, first }) {
  const normalizedType = normalizeAccountType(account.accountType)
  const type =
    ACCOUNT_TYPES.find((item) => item.value === normalizedType) ||
    ACCOUNT_TYPES[6]
  const Icon = type.icon
  const isBusy = busyId === account.id
  const negative = Number(account.balance || 0) < 0

  return (
    <div
      className={
        'flex min-w-0 items-center gap-3 px-4 py-3.5 ' +
        (first ? '' : 'border-t border-white/[0.06]')
      }
    >
      <button
        type="button"
        onClick={() => onEdit(account)}
        aria-label={'Editar cuenta ' + account.name}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <span
          className={
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' +
            (account.isActive
              ? 'bg-slate-800 text-slate-200'
              : 'bg-slate-800/60 text-slate-400')
          }
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-slate-100">
            {account.name}
          </span>
          <span className="block truncate text-xs text-slate-400">
            {account.institution || type.label}
            {account.currencyCode !== 'EUR'
              ? ' · ' + account.currencyCode
              : ''}{' '}
            ·{' '}
            {account.lastMovementOn
              ? 'Últ. mov. ' + formatDate(account.lastMovementOn)
              : 'Sin movimientos'}
          </span>
        </span>
        <strong
          className={
            'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums ' +
            (negative
              ? 'text-rose-300'
              : account.isActive
                ? 'text-slate-100'
                : 'text-slate-400')
          }
        >
          {formatMoney(account.balance, account.currencyCode)}
        </strong>
        {account.isActive && (
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>
      {!account.isActive && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onToggleActive(account)}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Reactivar
        </button>
      )}
    </div>
  )
}

export default function Cuentas() {
  const confirm = useConfirmationDialog()
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const formRef = useScrollToForm(formOpen, editingId)

  const loadAccounts = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError('')
      const response = await apiFetch('/api/cuentas', { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudieron cargar las cuentas.')
      if (!Array.isArray(result))
        throw new Error('La respuesta de cuentas no es válida.')
      setAccounts(result)
    } catch (error) {
      setLoadError(error.message || 'No se pudieron cargar las cuentas.')
      setAccounts([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAccounts()
  }, [loadAccounts])

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.isActive),
    [accounts],
  )
  const inactiveAccounts = useMemo(
    () => accounts.filter((account) => !account.isActive),
    [accounts],
  )
  const totalEuros = useMemo(
    () =>
      sumMoney(
        activeAccounts.filter(
          (account) => (account.currencyCode || 'EUR') === 'EUR',
        ),
        (account) => account.balance || 0,
      ),
    [activeAccounts],
  )
  const otherCurrencies = useMemo(() => {
    const byCurrency = new Map()
    for (const account of activeAccounts) {
      const code = account.currencyCode || 'EUR'
      if (code === 'EUR') continue
      byCurrency.set(code, [...(byCurrency.get(code) || []), account])
    }
    return [...byCurrency.entries()].map(([code, items]) =>
      formatMoney(
        sumMoney(items, (account) => account.balance || 0),
        code,
      ),
    )
  }, [activeAccounts])
  const editingAccount = editingId
    ? accounts.find((account) => account.id === editingId)
    : null

  const openNew = () => {
    setEditingId(null)
    setForm(emptyForm())
    setFormError('')
    setNotice('')
    setFormOpen(true)
  }

  const openEdit = (account) => {
    setEditingId(account.id)
    setForm({
      name: account.name || '',
      institution: account.institution || '',
      accountType: normalizeAccountType(account.accountType || 'bank'),
      currencyCode: account.currencyCode || 'EUR',
      openingBalance: String(account.openingBalance ?? account.balance ?? 0),
      openingBalanceDate: account.openingBalanceDate || todayInSpain(),
    })
    setFormError('')
    setNotice('')
    setFormOpen(true)
  }

  const saveAccount = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    const currencyCode = form.currencyCode.trim().toUpperCase()
    const openingBalance = Number(form.openingBalance)
    if (!name)
      return setFormError('Escribe un nombre para identificar la cuenta.')
    if (!/^[A-Z]{3}$/.test(currencyCode))
      return setFormError(
        'Introduce un código de moneda de tres letras, por ejemplo EUR.',
      )
    if (!editingId && !Number.isFinite(openingBalance))
      return setFormError('Introduce un saldo inicial válido.')
    if (!editingId && !form.openingBalanceDate)
      return setFormError('Selecciona la fecha del saldo inicial.')

    const payload = {
      name,
      institution: form.institution.trim(),
      accountType: form.accountType,
      currencyCode,
      ...(!editingId
        ? { openingBalance, openingBalanceDate: form.openingBalanceDate }
        : {}),
    }

    try {
      setSaving(true)
      setFormError('')
      const response = await apiFetch('/api/cuentas', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingId ? { accountId: editingId } : {}),
          ...payload,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar la cuenta.')
      setFormOpen(false)
      setEditingId(null)
      setNotice(
        editingId ? 'Cuenta actualizada.' : 'Cuenta creada correctamente.',
      )
      await loadAccounts()
    } catch (error) {
      setFormError(error.message || 'No se pudo guardar la cuenta.')
    } finally {
      setSaving(false)
    }
  }

  const deleteAccount = async (account) => {
    const approved = await confirm({
      title: '¿Eliminar esta cuenta definitivamente?',
      description: `Se intentará eliminar «${account.name}». Solo se podrá borrar si no tiene movimientos ni registros asociados. Si tiene historial, se conservará y podrás desactivar la cuenta.`,
      confirmLabel: 'Eliminar cuenta',
    })
    if (!approved) return

    try {
      setBusyId(account.id)
      setNotice('')
      setLoadError('')
      const response = await apiFetch('/api/cuentas', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: account.id }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo eliminar la cuenta.')
      setAccounts((current) => current.filter((item) => item.id !== account.id))
      setFormOpen(false)
      setEditingId(null)
      setNotice('Cuenta eliminada correctamente.')
    } catch (error) {
      setLoadError(error.message || 'No se pudo eliminar la cuenta.')
    } finally {
      setBusyId(null)
    }
  }

  const toggleActive = async (account) => {
    const nextState = !account.isActive
    if (!nextState) {
      const approved = await confirm({
        title: '¿Desactivar esta cuenta?',
        description: `«${account.name}» dejará de estar disponible para nuevos movimientos. Su saldo y su historial se conservarán, y podrás reactivarla más adelante.`,
        confirmLabel: 'Desactivar cuenta',
      })
      if (!approved) return
    }
    try {
      setBusyId(account.id)
      setNotice('')
      const response = await apiFetch('/api/cuentas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: account.id, isActive: nextState }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(
          result.error || 'No se pudo cambiar el estado de la cuenta.',
        )
      setAccounts((current) =>
        current.map((item) => (item.id === account.id ? result : item)),
      )
      if (!nextState) {
        setFormOpen(false)
        setEditingId(null)
      }
      setNotice(
        nextState
          ? 'Cuenta reactivada.'
          : 'Cuenta desactivada. Su historial se conserva.',
      )
    } catch (error) {
      setLoadError(error.message || 'No se pudo actualizar la cuenta.')
    } finally {
      setBusyId(null)
    }
  }

  const fieldClass =
    'mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-3 text-slate-100 outline-none focus:border-emerald-400'

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 pb-8">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-400">
            Total en tus cuentas
          </p>
          <p className="mt-1 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-slate-100">
            <TweenedEuros value={totalEuros} />
          </p>
          <p className="mt-2 text-[13px] text-slate-400">
            {activeAccounts.length}{' '}
            {activeAccounts.length === 1 ? 'cuenta activa' : 'cuentas activas'}
            {otherCurrencies.length > 0 && (
              <> · además {otherCurrencies.join(' · ')}</>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          aria-label="Añadir cuenta"
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-300"
        >
          <Plus className="h-4 w-4" strokeWidth={2.4} />
          <span className="hidden min-[380px]:inline">Añadir cuenta</span>
        </button>
      </header>

      {notice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-200"
        >
          {notice}
        </p>
      )}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-500/[0.06] p-4 text-sm text-rose-200"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadAccounts()}
            className="min-h-9 rounded-lg border border-rose-400/30 px-3 text-xs font-semibold hover:bg-rose-500/10"
          >
            Reintentar
          </button>
        </div>
      )}

      {formOpen && (
        <form
          ref={formRef}
          onSubmit={saveAccount}
          className="scroll-mt-24 space-y-4 rounded-2xl border border-white/[0.08] bg-slate-900 p-4 sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {editingId ? 'Editar cuenta' : 'Nueva cuenta'}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {editingId
                  ? 'Los movimientos históricos seguirán vinculados a esta cuenta.'
                  : 'El saldo inicial es la referencia desde la fecha elegida.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false)
                setEditingId(null)
              }}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800"
              aria-label="Cerrar formulario"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm text-slate-300">
              Nombre de la cuenta *
              <input
                required
                maxLength={80}
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                className={fieldClass}
                placeholder="Ej. Mi cuenta principal"
              />
            </label>
            <label className="text-sm text-slate-300">
              Banco o entidad (opcional)
              <input
                maxLength={100}
                value={form.institution}
                onChange={(event) =>
                  setForm({ ...form, institution: event.target.value })
                }
                className={fieldClass}
                placeholder="Ej. Banco, emisor o entidad"
              />
            </label>
            <label className="text-sm text-slate-300">
              Tipo de cuenta
              <FinanceSelect
                value={form.accountType}
                onChange={(event) =>
                  setForm({ ...form, accountType: event.target.value })
                }
                className={fieldClass}
              >
                {ACCOUNT_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </FinanceSelect>
            </label>
            <label className="text-sm text-slate-300">
              Moneda
              <input
                required
                maxLength={3}
                minLength={3}
                value={form.currencyCode}
                onChange={(event) =>
                  setForm({
                    ...form,
                    currencyCode: event.target.value.toUpperCase(),
                  })
                }
                className={fieldClass + ' uppercase'}
                placeholder="EUR"
              />
            </label>
            {!editingId && (
              <>
                <label className="text-sm text-slate-300">
                  Saldo inicial
                  <input
                    required
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={form.openingBalance}
                    onChange={(event) =>
                      setForm({ ...form, openingBalance: event.target.value })
                    }
                    className={fieldClass}
                  />
                </label>
                <label className="text-sm text-slate-300">
                  Fecha del saldo inicial
                  <FinanceDatePicker
                    required
                    value={form.openingBalanceDate}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        openingBalanceDate: event.target.value,
                      })
                    }
                    className={fieldClass}
                    type="date"
                  />
                </label>
              </>
            )}
          </div>

          {editingId && (
            <p className="rounded-xl bg-slate-800/60 p-3 text-xs leading-5 text-slate-400">
              Para ajustar el saldo real sin inventar movimientos, utiliza el
              lápiz junto al saldo de la cuenta en Inicio. La moneda se bloquea
              cuando ya existen movimientos.
            </p>
          )}
          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-400/20 bg-rose-500/[0.06] p-3 text-sm text-rose-200"
            >
              {formError}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false)
                setEditingId(null)
              }}
              disabled={saving}
              className="min-h-11 rounded-xl border border-white/10 px-4 text-sm font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {saving
                ? 'Guardando…'
                : editingId
                  ? 'Guardar cambios'
                  : 'Crear cuenta'}
            </button>
          </div>

          {editingAccount && (
            <div className="flex flex-wrap gap-2 border-t border-white/[0.06] pt-4">
              <button
                type="button"
                disabled={busyId === editingAccount.id}
                onClick={() => toggleActive(editingAccount)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50"
              >
                {busyId === editingAccount.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                {editingAccount.isActive ? 'Desactivar' : 'Reactivar'}
              </button>
              <button
                type="button"
                disabled={busyId === editingAccount.id}
                onClick={() => deleteAccount(editingAccount)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-400/25 px-3 text-xs font-medium text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
              >
                {busyId === editingAccount.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Eliminar
              </button>
            </div>
          )}
        </form>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">
            Cuentas activas
          </h2>
          {loading && (
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          )}
        </div>

        {!loading && !loadError && activeAccounts.length === 0 && (
          <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-8 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-slate-400">
              <Wallet className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-200">
              Todavía no tienes cuentas activas
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Añade tu primer banco, tarjeta o cuenta de efectivo para registrar
              movimientos.
            </p>
          </div>
        )}

        {activeAccounts.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
            {activeAccounts.map((account, index) => (
              <AccountRow
                key={account.id}
                first={index === 0}
                account={account}
                onEdit={openEdit}
                onToggleActive={toggleActive}
                busyId={busyId}
              />
            ))}
          </div>
        )}
      </div>

      {inactiveAccounts.length > 0 && (
        <details className="overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-medium text-slate-300">
            <span>Cuentas desactivadas ({inactiveAccounts.length})</span>
            <span className="hidden text-xs font-normal text-slate-400 sm:inline">
              Se conserva su historial
            </span>
          </summary>
          <div className="border-t border-white/[0.06]">
            {inactiveAccounts.map((account, index) => (
              <AccountRow
                key={account.id}
                first={index === 0}
                account={account}
                onEdit={openEdit}
                onToggleActive={toggleActive}
                busyId={busyId}
              />
            ))}
          </div>
        </details>
      )}

      <p className="text-xs leading-5 text-slate-400">
        Puedes eliminar definitivamente las cuentas que no tengan movimientos ni
        registros asociados. Si una cuenta tiene historial, Finanzas bloqueará
        su eliminación para proteger tus datos; en ese caso, desactívala.
      </p>
    </section>
  )
}
