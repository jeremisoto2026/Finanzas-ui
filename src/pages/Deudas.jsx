import EmptyState from '@/components/ui/EmptyState'
import { celebrate, notifyError, notifySuccess } from '@/lib/feedback'
import { apiFetch } from '@/lib/api'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  CircleCheck,
  HandCoins,
  RefreshCw,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react'
import { sumMoney } from '@/lib/finance-core'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))
const today = () => {
  const date = new Date()
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10)
}
const idempotencyKey = (debtId) => 'debt:' + debtId + ':' + crypto.randomUUID()

const emptyForm = {
  personName: '',
  amount: '',
  outstandingAmount: '',
  direction: 'receivable',
  description: '',
  dueOn: '',
  accountId: '',
  creationKey: '',
}

export default function Deudas() {
  const confirm = useConfirmationDialog()
  const [debts, setDebts] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settling, setSettling] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [settlement, setSettlement] = useState(null)

  const loadDebts = async () => {
    try {
      setLoading(true)
      setError('')
      const [debtsResponse, accountsResponse] = await Promise.all([
        apiFetch('/api/deudas', { cache: 'no-store' }),
        apiFetch('/api/cuentas', { cache: 'no-store' }),
      ])
      if (!debtsResponse.ok)
        throw new Error('No se pudieron cargar las deudas.')
      const debtRows = await debtsResponse.json()
      setDebts(Array.isArray(debtRows) ? debtRows : [])
      if (accountsResponse.ok) {
        const accountRows = await accountsResponse.json()
        setAccounts(
          Array.isArray(accountRows)
            ? accountRows.filter(
                (row) => row.currencyCode === 'EUR' && row.isActive !== false,
              )
            : [],
        )
      }
    } catch (err) {
      setError(err.message || 'Error al cargar las deudas.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDebts()
  }, [])

  const activeDebts = useMemo(
    () =>
      debts.filter((debt) => !['settled', 'written_off'].includes(debt.status)),
    [debts],
  )
  const totals = useMemo(
    () => ({
      receivable: sumMoney(
        activeDebts.filter((debt) => debt.direction === 'receivable'),
        (debt) => debt.outstandingAmount || 0,
      ),
      payable: sumMoney(
        activeDebts.filter((debt) => debt.direction === 'payable'),
        (debt) => debt.outstandingAmount || 0,
      ),
    }),
    [activeDebts],
  )

  const openNew = () => {
    setEditingId(null)
    const defaultAccount =
      accounts.find((account) => account.name === 'Revolut') || accounts[0]
    setForm({
      ...emptyForm,
      accountId: defaultAccount?.id || '',
      creationKey: 'debt-create:' + crypto.randomUUID(),
    })
    setError('')
    setNotice('')
    setFormOpen(true)
  }

  const openEdit = (debt) => {
    setEditingId(debt.id)
    setForm({
      personName: debt.personName,
      amount: String(debt.originalAmount),
      outstandingAmount: String(debt.outstandingAmount),
      direction: debt.direction,
      description: debt.description || '',
      dueOn: debt.dueOn || '',
      accountId: debt.accountId || '',
      creationKey: '',
    })
    setError('')
    setNotice('')
    setFormOpen(true)
  }

  const submit = async (event) => {
    event.preventDefault()
    const amount = Number(form.amount)
    const outstandingAmount = Number(
      form.outstandingAmount === '' ? form.amount : form.outstandingAmount,
    )
    if (
      !form.personName.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !Number.isFinite(outstandingAmount) ||
      outstandingAmount < 0 ||
      outstandingAmount > amount
    ) {
      setError('Revisa la persona, el importe original y el saldo pendiente.')
      return
    }
    if (!editingId && !form.accountId) {
      setError(
        form.direction === 'receivable'
          ? 'Selecciona la cuenta desde la que prestaste el dinero.'
          : 'Selecciona la cuenta donde recibiste el dinero.',
      )
      return
    }

    try {
      setSaving(true)
      setError('')
      const response = await apiFetch('/api/deudas', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          ...form,
          amount,
          outstandingAmount,
          ...(editingId
            ? {}
            : {
                accountId: form.accountId,
                occurredOn: today(),
                idempotencyKey: form.creationKey,
              }),
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar la deuda.')
      setDebts((current) =>
        editingId
          ? current.map((item) => (item.id === editingId ? result : item))
          : [result, ...current],
      )
      setForm(emptyForm)
      setEditingId(null)
      setFormOpen(false)
      notifySuccess('Deuda guardada')
      setNotice(
        result.alreadyRecorded
          ? 'Este préstamo ya estaba registrado. No se ha duplicado el movimiento.'
          : form.direction === 'receivable'
            ? 'Préstamo guardado y gasto descontado de la cuenta seleccionada.'
            : 'Préstamo recibido registrado como ingreso. La deuda sigue activa hasta que registres su pago.',
      )
    } catch (err) {
      setError(err.message || 'No se pudo guardar la deuda.')
    } finally {
      setSaving(false)
    }
  }

  const openSettlement = (debt) => {
    const defaultAccount =
      accounts.find((account) => account.id === debt.accountId) ||
      accounts.find((account) => account.name === 'Revolut') ||
      accounts[0]
    setError('')
    setNotice('')
    setSettlement({
      debt,
      amount: String(debt.outstandingAmount),
      accountId: defaultAccount?.id || '',
      occurredOn: today(),
      idempotencyKey: idempotencyKey(debt.id),
    })
  }

  const submitSettlement = async (event) => {
    event.preventDefault()
    if (!settlement) return
    const amount = Number(settlement.amount)
    if (
      !settlement.accountId ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > Number(settlement.debt.outstandingAmount)
    ) {
      setError(
        'Selecciona una cuenta e introduce un importe válido que no supere el saldo pendiente.',
      )
      return
    }
    try {
      setSettling(true)
      setError('')
      const response = await apiFetch('/api/deudas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'settle',
          id: settlement.debt.id,
          accountId: settlement.accountId,
          amount,
          occurredOn: settlement.occurredOn,
          idempotencyKey: settlement.idempotencyKey,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo registrar el cobro o pago.')
      setDebts((current) =>
        current.map((item) =>
          item.id === result.debt.id ? result.debt : item,
        ),
      )
      setSettlement(null)
      if (result.debt?.status === 'settled') {
        celebrate(
          settlement.debt.direction === 'receivable'
            ? 'Te lo han devuelto todo'
            : 'Deuda saldada',
        )
      } else {
        notifySuccess(
          settlement.debt.direction === 'receivable'
            ? 'Cobro registrado'
            : 'Pago registrado',
        )
      }
      setNotice(
        result.alreadyRecorded
          ? 'Este movimiento ya estaba registrado. No se ha creado otro cargo o ingreso.'
          : settlement.debt.direction === 'receivable'
            ? 'Cobro registrado como ingreso en la cuenta seleccionada.'
            : 'Pago registrado como gasto en la cuenta seleccionada.',
      )
    } catch (err) {
      notifyError()
      setError(err.message || 'No se pudo registrar el movimiento.')
    } finally {
      setSettling(false)
    }
  }

  const deleteDebt = async (debt) => {
    const approved = await confirm({
      title: '¿Eliminar esta deuda?',
      description: `Se eliminará la deuda de «${debt.personName}» y también el gasto o ingreso del préstamo y los cobros o pagos que registraste desde aquí. Tus cuentas volverán al saldo de antes.`,
      confirmLabel: 'Eliminar deuda',
    })
    if (!approved) return
    try {
      const response = await apiFetch('/api/deudas', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: debt.id }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo eliminar la deuda.')
      setDebts((current) => current.filter((item) => item.id !== debt.id))
      setNotice('Deuda eliminada junto con sus movimientos.')
    } catch (err) {
      setError(err.message || 'No se pudo eliminar la deuda.')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 text-slate-100">
      {settlement && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitSettlement}
            role="dialog"
            aria-modal="true"
            aria-labelledby="deudas-settlement-title"
            className="w-full max-w-lg space-y-4 rounded-2xl border border-white/10 bg-slate-900 p-5 "
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Registrar movimiento bancario
                </p>
                <h2
                  id="deudas-settlement-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  {settlement.debt.direction === 'receivable'
                    ? 'Registrar cobro'
                    : 'Registrar pago'}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  {settlement.debt.personName} · Pendiente{' '}
                  {euro(settlement.debt.outstandingAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettlement(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="block text-sm text-slate-300">
              {settlement.debt.direction === 'receivable'
                ? 'Cuenta donde recibiste el dinero'
                : 'Cuenta desde la que realizaste el pago'}
              <FinanceSelect
                required
                value={settlement.accountId}
                onChange={(event) =>
                  setSettlement((current) => ({
                    ...current,
                    accountId: event.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
              >
                <option value="">Seleccionar cuenta</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                  </option>
                ))}
              </FinanceSelect>
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm text-slate-300">
                Importe de este movimiento (€)
                <input
                  required
                  type="number"
                  min="0.01"
                  max={settlement.debt.outstandingAmount}
                  step="0.01"
                  value={settlement.amount}
                  onChange={(event) =>
                    setSettlement((current) => ({
                      ...current,
                      amount: event.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
                />
              </label>
              <label className="block text-sm text-slate-300">
                Fecha
                <FinanceDatePicker
                  required
                  value={settlement.occurredOn}
                  onChange={(event) =>
                    setSettlement((current) => ({
                      ...current,
                      occurredOn: event.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2.5 text-white"
                  type="date"
                />
              </label>
            </div>
            <p className="rounded-lg border border-white/10 bg-slate-950/50 p-3 text-xs leading-5 text-slate-400">
              {settlement.debt.direction === 'receivable'
                ? 'El importe se añadirá al saldo de la cuenta como ingreso y reducirá lo que te deben.'
                : 'El importe se descontará del saldo de la cuenta como gasto y reducirá lo que debes.'}{' '}
              Puedes registrar pagos parciales.
            </p>
            <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-4">
              <button
                type="button"
                onClick={() => setSettlement(null)}
                className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={settling || accounts.length === 0}
                className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:opacity-50"
              >
                {settling
                  ? 'Registrando…'
                  : settlement.debt.direction === 'receivable'
                    ? 'Registrar cobro'
                    : 'Registrar pago'}
              </button>
            </div>
          </form>
        </div>
      )}

      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="sr-only">Préstamos y deudas</h1>
          <p className="text-[13px] leading-6 text-slate-400">
            Al registrar un cobro o pago, elige la cuenta. El movimiento
            actualiza el saldo bancario y el pendiente de la deuda, sin
            duplicarlo.
          </p>
        </div>
        <button
          onClick={openNew}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 hover:bg-emerald-300"
        >
          <Plus className="h-4 w-4" /> Registrar deuda
        </button>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-400">Te deben</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-400">
            {euro(totals.receivable)}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-400">Debes</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-rose-300">
            {euro(totals.payable)}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-800 bg-rose-950/30 p-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="finance-drop-in rounded-lg border border-emerald-800 bg-emerald-950/30 p-3 text-sm text-emerald-200"
        >
          {notice}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={submit}
          className="space-y-4 rounded-xl border border-white/[0.06] bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-white">
              {editingId ? 'Editar deuda o préstamo' : 'Nueva deuda o préstamo'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false)
                setEditingId(null)
              }}
              className="rounded-lg px-3 py-1.5 text-sm text-slate-400 hover:bg-slate-800"
            >
              Cerrar
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="text-sm text-slate-300">
              Persona
              <input
                value={form.personName}
                onChange={(event) =>
                  setForm({ ...form, personName: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
                required
              />
            </label>
            <label className="text-sm text-slate-300">
              Tipo
              <FinanceSelect
                value={form.direction}
                onChange={(event) => {
                  const direction = event.target.value
                  const defaultAccount =
                    accounts.find((account) => account.name === 'Revolut') ||
                    accounts[0]
                  setForm({
                    ...form,
                    direction,
                    accountId:
                      direction === 'payable'
                        ? ''
                        : form.accountId || defaultAccount?.id || '',
                  })
                }}
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
              >
                <option value="receivable">Me deben</option>
                <option value="payable">Yo debo</option>
              </FinanceSelect>
            </label>
            <label className="text-sm text-slate-300">
              Importe original (€)
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(event) =>
                  setForm({
                    ...form,
                    amount: event.target.value,
                    outstandingAmount:
                      form.outstandingAmount === ''
                        ? event.target.value
                        : form.outstandingAmount,
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
                required
              />
            </label>
            <label className="text-sm text-slate-300">
              Saldo pendiente (€)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.outstandingAmount}
                onChange={(event) =>
                  setForm({ ...form, outstandingAmount: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
                placeholder="Igual al importe original"
              />
            </label>
            <label className="text-sm text-slate-300">
              Fecha prevista (opcional)
              <FinanceDatePicker
                value={form.dueOn}
                onChange={(event) =>
                  setForm({ ...form, dueOn: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
                type="date"
              />
            </label>
            {!editingId && (
              <label className="text-sm text-slate-300">
                {form.direction === 'receivable'
                  ? 'Cuenta desde la que prestaste el dinero'
                  : 'Cuenta donde recibiste el dinero'}
                <FinanceSelect
                  required
                  value={form.accountId}
                  onChange={(event) =>
                    setForm({ ...form, accountId: event.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
                >
                  <option value="">Seleccionar cuenta</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} · {euro(account.balance)}
                    </option>
                  ))}
                </FinanceSelect>
                <span className="mt-1 block text-xs text-slate-400">
                  {form.direction === 'receivable'
                    ? 'Al guardar, se registrará un gasto por el importe original y se descontará de esta cuenta.'
                    : 'Al guardar, se registrará un ingreso por el importe original y aumentará el saldo de esta cuenta.'}
                </span>
              </label>
            )}
            <label className="text-sm text-slate-300 md:col-span-2">
              Descripción
              <input
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false)
                setEditingId(null)
              }}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 disabled:opacity-50"
            >
              {saving
                ? 'Guardando…'
                : editingId
                  ? 'Guardar cambios'
                  : 'Guardar deuda'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-slate-400">
          <RefreshCw className="h-5 w-5 animate-spin" /> Cargando deudas…
        </div>
      ) : debts.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="Todavía no tienes préstamos ni deudas"
          description="Apunta aquí el dinero que te deben o que debes, y lo verás bajar con cada pago."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-slate-900">
          <div className="divide-y divide-white/[0.06]">
            {debts.map((debt) => {
              const receivable = debt.direction === 'receivable'
              const closed = ['settled', 'written_off'].includes(debt.status)
              const original = Number(debt.originalAmount || 0)
              return (
                <article key={debt.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-semibold text-white">
                          {debt.personName}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${receivable ? 'bg-emerald-900/40 text-emerald-300' : 'bg-rose-900/40 text-rose-300'}`}
                        >
                          {receivable ? 'Te deben' : 'Debes'}
                        </span>
                        {debt.status === 'settled' && (
                          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                            Saldada
                          </span>
                        )}
                      </div>
                      {debt.dueOn && (
                        <p className="mt-1 text-xs text-slate-400">
                          Fecha prevista:{' '}
                          {new Date(
                            `${debt.dueOn}T00:00:00`,
                          ).toLocaleDateString('es-ES', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p
                        className={`text-lg font-bold tabular-nums ${closed ? 'text-slate-400' : receivable ? 'text-emerald-400' : 'text-rose-400'}`}
                      >
                        {euro(debt.outstandingAmount)}
                      </p>
                      {original > 0 && (
                        <p className="text-xs text-slate-400">
                          pendiente de {euro(original)}
                        </p>
                      )}
                    </div>
                  </div>
                  {debt.description && (
                    <p className="mt-2 max-w-2xl text-sm text-slate-400">
                      {debt.description}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-2">
                    {!closed && (
                      <button
                        type="button"
                        onClick={() => openSettlement(debt)}
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-900/30 px-3 text-sm font-medium text-emerald-300 hover:bg-emerald-900/50 sm:flex-none"
                      >
                        <CircleCheck className="h-4 w-4" />
                        {receivable ? 'Registrar cobro' : 'Registrar pago'}
                      </button>
                    )}
                    <div className="ml-auto flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(debt)}
                        aria-label={`Editar deuda de ${debt.personName}`}
                        title="Editar"
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800"
                      >
                        <SquarePen className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteDebt(debt)}
                        aria-label={`Eliminar deuda de ${debt.personName}`}
                        title="Eliminar"
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-300 hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
