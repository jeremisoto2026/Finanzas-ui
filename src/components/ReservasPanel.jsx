import TweenedEuros from '@/components/ui/TweenedEuros'
import EmptyState from '@/components/ui/EmptyState'
import { apiFetch } from '@/lib/api'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  PiggyBank,
  SquarePen,
  LockOpen,
  Target,
  Trash2,
  X,
  RefreshCw,
} from 'lucide-react'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { sumMoneyBy } from '@/lib/finance-core'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { saveReservationGoal } from '@/lib/reservation-goals'
import { supabase } from '@/lib/supabase'
import { fromCents, toCents } from '@/lib/finance-core'
import SavingsGoals from '@/components/SavingsGoals'
import { takePageDraft } from '@/lib/page-drafts'

const today = () => {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10)
}
const money = (value, currency = 'EUR') =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency,
  }).format(Number(value || 0))
const emptyForm = {
  name: '',
  amount: '',
  accountId: '',
  reservedOn: today(),
  notes: '',
  goalAmount: '',
  goalDate: '',
}

export default function ReservasPanel() {
  const confirm = useConfirmationDialog()
  const [reservations, setReservations] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [formKind, setFormKind] = useState('reservation')
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = async () => {
    try {
      setLoading(true)
      setError('')
      const [reservationsResponse, accountsResponse] = await Promise.all([
        apiFetch('/api/compromisos?resource=reservations', {
          cache: 'no-store',
        }),
        apiFetch('/api/cuentas', { cache: 'no-store' }),
      ])
      if (!reservationsResponse.ok)
        throw new Error('No se pudieron cargar las reservas.')
      if (!accountsResponse.ok)
        throw new Error(
          'No se pudieron cargar tus cuentas. Inténtalo de nuevo.',
        )
      const [rows, accountRows] = await Promise.all([
        reservationsResponse.json(),
        accountsResponse.json(),
      ])
      if (!Array.isArray(rows) || !Array.isArray(accountRows)) {
        throw new Error('La respuesta de reservas o cuentas no es válida.')
      }
      setReservations(rows)
      setAccounts(accountRows.filter((account) => account.isActive !== false))
    } catch (loadError) {
      setError(loadError.message || 'No se pudieron cargar las reservas.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  // «¿Me lo puedo permitir?» puede pedir una meta ya rellenada.
  const [goalDraft] = useState(() => takePageDraft('reservation-goal'))
  const [goalDraftUsed, setGoalDraftUsed] = useState(false)
  useEffect(() => {
    if (!goalDraft || goalDraftUsed || loading) return
    setGoalDraftUsed(true)
    setEditingId(null)
    setFormKind('goal')
    setForm({
      ...emptyForm,
      name: String(goalDraft.name || ''),
      goalAmount: goalDraft.goalAmount ? String(goalDraft.goalAmount) : '',
      goalDate: goalDraft.goalDate || '',
      accountId: accounts[0]?.id || '',
      reservedOn: today(),
    })
    setError('')
    setNotice('')
    setFormOpen(true)
  }, [goalDraft, goalDraftUsed, loading, accounts])

  const activeReservations = useMemo(
    () => reservations.filter((item) => item.status === 'active'),
    [reservations],
  )
  const isGoal = (item) =>
    Number(item.goalAmount) > 0 && item.status !== 'consumed'
  const goals = useMemo(() => reservations.filter(isGoal), [reservations])
  const plainReservations = useMemo(
    () => reservations.filter((item) => !isGoal(item)),
    [reservations],
  )
  const reservedByCurrency = useMemo(
    () =>
      sumMoneyBy(
        activeReservations,
        (item) => item.currencyCode || 'EUR',
        (item) => item.amount,
      ),
    [activeReservations],
  )

  const openNew = (kind = 'reservation') => {
    setEditingId(null)
    setFormKind(kind)
    setForm({
      ...emptyForm,
      accountId: accounts[0]?.id || '',
      reservedOn: today(),
    })
    setError('')
    setNotice('')
    setFormOpen(true)
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setFormKind(isGoal(item) ? 'goal' : 'reservation')
    setForm({
      name: item.name,
      amount: String(item.amount),
      accountId: item.accountId,
      reservedOn: item.reservedOn || today(),
      notes: item.notes || '',
      goalAmount: item.goalAmount ? String(item.goalAmount) : '',
      goalDate: item.goalDate || '',
    })
    setError('')
    setNotice('')
    setFormOpen(true)
  }

  const save = async (event) => {
    event.preventDefault()
    const amount = Number(form.amount)
    if (
      !form.name.trim() ||
      !form.accountId ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setError(
        formKind === 'goal'
          ? 'Indica un nombre, una cuenta y cuánto apartas para empezar (más de cero).'
          : 'Indica un concepto, una cuenta y un importe mayor que cero.',
      )
      return
    }
    const goalAmount = formKind === 'goal' ? Number(form.goalAmount) : null
    if (
      formKind === 'goal' &&
      (!Number.isFinite(goalAmount) || goalAmount <= 0)
    ) {
      setError('Indica cuánto quieres ahorrar en total.')
      return
    }
    try {
      setSaving(true)
      setError('')
      const response = await apiFetch(
        '/api/compromisos?resource=reservations',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(editingId ? { id: editingId } : {}),
            name: form.name,
            accountId: form.accountId,
            reservedOn: form.reservedOn,
            notes: form.notes,
            amount,
          }),
        },
      )
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar la reserva.')
      const previousGoal = reservations.find((item) => item.id === result.id)
      const goalDate = form.goalDate || null
      if (
        formKind === 'goal' &&
        ((previousGoal?.goalAmount ?? null) !== goalAmount ||
          (previousGoal?.goalDate ?? null) !== goalDate)
      ) {
        Object.assign(
          result,
          await saveReservationGoal(supabase, {
            id: result.id,
            goalAmount,
            goalDate,
          }),
        )
      } else if (previousGoal) {
        result.goalAmount = previousGoal.goalAmount ?? null
        result.goalDate = previousGoal.goalDate ?? null
      }
      setReservations((current) =>
        editingId
          ? current.map((item) => (item.id === editingId ? result : item))
          : [result, ...current],
      )
      setFormOpen(false)
      setEditingId(null)
      setNotice(
        formKind === 'goal'
          ? 'Meta guardada. El saldo bancario no se ha modificado.'
          : 'Reserva guardada. El saldo bancario no se ha modificado.',
      )
    } catch (saveError) {
      setError(saveError.message || 'No se pudo guardar la reserva.')
    } finally {
      setSaving(false)
    }
  }

  const changeStatus = async (item, status) => {
    try {
      setSaving(true)
      setError('')
      const response = await apiFetch(
        '/api/compromisos?resource=reservations',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id, status }),
        },
      )
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo actualizar la reserva.')
      setReservations((current) =>
        current.map((row) =>
          row.id === item.id
            ? { ...result, goalAmount: row.goalAmount, goalDate: row.goalDate }
            : row,
        ),
      )
      const goal = isGoal(item)
      setNotice(
        status === 'released'
          ? goal
            ? 'Meta terminada. Ese dinero vuelve a estar libre; el saldo bancario no ha cambiado.'
            : 'Reserva liberada. El saldo bancario no ha cambiado.'
          : goal
            ? 'Meta activada de nuevo.'
            : 'Reserva activada de nuevo.',
      )
    } catch (statusError) {
      setError(statusError.message || 'No se pudo actualizar la reserva.')
    } finally {
      setSaving(false)
    }
  }

  // Aportar o retirar dinero de una meta sin abrir el formulario.
  const moveGoalMoney = async (item, deltaCents) => {
    const nextCents = toCents(item.amount) + deltaCents
    if (nextCents <= 0) {
      setError('No puedes retirar todo el ahorro de la meta.')
      return false
    }
    try {
      setSaving(true)
      setError('')
      setNotice('')
      const response = await apiFetch(
        '/api/compromisos?resource=reservations',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: item.id,
            name: item.name,
            accountId: item.accountId,
            reservedOn: item.reservedOn || today(),
            notes: item.notes || '',
            amount: fromCents(nextCents),
          }),
        },
      )
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo actualizar la meta.')
      setReservations((current) =>
        current.map((row) =>
          row.id === item.id
            ? { ...result, goalAmount: row.goalAmount, goalDate: row.goalDate }
            : row,
        ),
      )
      const moved = money(fromCents(Math.abs(deltaCents)), item.currencyCode)
      setNotice(
        deltaCents > 0
          ? `Has añadido ${moved} a «${item.name}».`
          : `Has retirado ${moved} de «${item.name}». Ese dinero vuelve a estar libre.`,
      )
      return true
    } catch (moveError) {
      setError(moveError.message || 'No se pudo actualizar la meta.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item) => {
    const goal = isGoal(item)
    const approved = await confirm({
      title: goal ? '¿Eliminar esta meta?' : '¿Eliminar esta reserva?',
      description: `Se eliminará «${item.name}» del seguimiento. No se creará ni eliminará ningún movimiento bancario.`,
      confirmLabel: goal ? 'Eliminar meta' : 'Eliminar reserva',
    })
    if (!approved) return
    try {
      setSaving(true)
      setError('')
      const response = await apiFetch(
        '/api/compromisos?resource=reservations',
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id }),
        },
      )
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo eliminar la reserva.')
      setReservations((current) =>
        current.filter((row) => row.id !== result.id),
      )
    } catch (deleteError) {
      setError(deleteError.message || 'No se pudo eliminar la reserva.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div>
            <h2 className="sr-only">Reservas de dinero</h2>
            <p className="max-w-2xl text-[13px] leading-6 text-slate-400">
              Aparta dinero para un pago concreto (reserva) o ahorra poco a poco
              para algo (meta). Ninguna crea un gasto ni cambia el saldo
              bancario: solo reducen tu dinero libre.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => openNew('goal')}
            disabled={!accounts.length || saving}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-400/40 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
          >
            <Target className="h-4 w-4" /> Nueva meta
          </button>
          <button
            type="button"
            onClick={() => openNew('reservation')}
            disabled={!accounts.length || saving}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
          >
            <Plus className="h-4 w-4" /> Nueva reserva
          </button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-800/40 bg-emerald-950/20 p-4">
          <p className="text-sm text-emerald-200">Dinero reservado activo</p>
          {Object.entries(reservedByCurrency).length ? (
            Object.entries(reservedByCurrency).map(([currency, amount]) => (
              <p
                key={currency}
                className="mt-1 text-2xl font-bold tabular-nums text-white"
              >
                <TweenedEuros value={amount} currency={currency} />
              </p>
            ))
          ) : (
            <p className="mt-1 text-2xl font-bold tabular-nums text-white">
              {money(0)}
            </p>
          )}
          <p className="mt-1 text-xs text-emerald-200/60">
            {activeReservations.length}{' '}
            {activeReservations.length === 1
              ? 'reserva activa'
              : 'reservas activas'}{' '}
            · importes separados por moneda
          </p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-slate-950/40 p-4">
          <p className="text-sm text-slate-300">Cómo funciona</p>
          <p className="mt-1 text-sm leading-5 text-slate-400">
            Al liberar una reserva recuperas ese importe como dinero libre.
            Después registra el gasto real para que el saldo bancario refleje el
            pago.
          </p>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-rose-800/60 bg-rose-950/30 p-3 text-sm text-rose-200"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-800/50 bg-emerald-950/20 p-3 text-sm text-emerald-200"
        >
          {notice}
        </p>
      )}

      {formOpen && (
        <form
          onSubmit={save}
          className="space-y-3 rounded-xl border border-white/10 bg-slate-950/50 p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-semibold text-white">
              {formKind === 'goal'
                ? editingId
                  ? 'Editar meta de ahorro'
                  : 'Nueva meta de ahorro'
                : editingId
                  ? 'Editar reserva'
                  : 'Crear reserva'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-slate-300">
              {formKind === 'goal' ? '¿Para qué ahorras?' : 'Concepto'}
              <input
                required
                maxLength={100}
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder={
                  formKind === 'goal'
                    ? 'Vacaciones, coche, fondo de emergencia…'
                    : 'Alquiler, abogado, comida…'
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-white"
              />
            </label>
            {formKind === 'goal' && (
              <>
                <label className="text-sm text-slate-300">
                  ¿Cuánto quieres ahorrar en total?
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Ej. 1200"
                    value={form.goalAmount}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        goalAmount: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-white"
                  />
                </label>
                <label className="text-sm text-slate-300">
                  ¿Para cuándo? (opcional)
                  <FinanceDatePicker
                    value={form.goalDate}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        goalDate: event.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-white"
                    type="date"
                  />
                </label>
              </>
            )}
            <label className="text-sm text-slate-300">
              Cuenta de donde apartarás el dinero
              <FinanceSelect
                required
                value={form.accountId}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    accountId: event.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-white"
              >
                <option value="">Seleccionar cuenta</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} · {account.currencyCode}
                  </option>
                ))}
              </FinanceSelect>
            </label>
            {!(formKind === 'goal' && editingId) && (
              <label className="text-sm text-slate-300">
                {formKind === 'goal'
                  ? 'Cuánto apartas para empezar'
                  : 'Importe'}{' '}
                (
                {accounts.find((account) => account.id === form.accountId)
                  ?.currencyCode || 'EUR'}
                )
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      amount: event.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-white"
                />
              </label>
            )}
            {formKind !== 'goal' && (
              <label className="text-sm text-slate-300">
                Fecha
                <FinanceDatePicker
                  required
                  value={form.reservedOn}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      reservedOn: event.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-white"
                  type="date"
                />
              </label>
            )}
            <label className="text-sm text-slate-300 sm:col-span-2">
              Notas (opcional)
              <textarea
                rows={2}
                maxLength={500}
                value={form.notes}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    notes: event.target.value,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-white"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300"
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
                : formKind === 'goal'
                  ? 'Guardar meta'
                  : 'Guardar reserva'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-slate-400">
          <RefreshCw className="h-4 w-4 animate-spin" /> Cargando reservas…
        </div>
      ) : reservations.length === 0 ? (
        <EmptyState
          dashed
          icon={PiggyBank}
          title="Todavía no tienes reservas ni metas"
          description="Empieza con «Nueva meta» si quieres ahorrar para algo, o con «Nueva reserva» para apartar dinero de un pago."
        />
      ) : (
        <div className="space-y-5">
          <SavingsGoals
            goals={goals}
            today={today()}
            busy={saving}
            onMove={moveGoalMoney}
            onEdit={openEdit}
            onFinish={changeStatus}
            onRemove={remove}
          />
          {plainReservations.length > 0 && (
            <div className="space-y-2.5">
              {goals.length > 0 && (
                <h2 className="px-1 text-xs font-semibold text-slate-400">
                  Reservas
                </h2>
              )}
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.06]">
                {plainReservations.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-medium text-white">{item.name}</h3>
                        <span
                          className={
                            item.status === 'active'
                              ? 'rounded-full bg-emerald-900/40 px-2 py-0.5 text-xs text-emerald-300'
                              : item.status === 'consumed'
                                ? 'rounded-full bg-sky-900/40 px-2 py-0.5 text-xs text-sky-300'
                                : 'rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-400'
                          }
                        >
                          {item.status === 'active'
                            ? 'Activa'
                            : item.status === 'consumed'
                              ? 'Utilizada'
                              : 'Liberada'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {item.accountName} ·{' '}
                        {item.reservedOn
                          ? new Date(
                              item.reservedOn + 'T00:00:00',
                            ).toLocaleDateString('es-ES')
                          : 'Fecha no indicada'}
                      </p>
                      {item.notes && (
                        <p className="mt-1 text-sm text-slate-400">
                          {item.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                      <p className="text-lg font-semibold tabular-nums text-white">
                        {money(item.amount, item.currencyCode)}
                      </p>
                      <div className="flex items-center gap-1">
                        {item.status !== 'consumed' && (
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            disabled={saving}
                            className="rounded-lg p-2 text-sky-300 hover:bg-slate-800 disabled:opacity-50"
                            aria-label={`Editar reserva ${item.name}`}
                          >
                            <SquarePen className="h-4 w-4" />
                          </button>
                        )}
                        {item.status === 'active' ? (
                          <button
                            type="button"
                            onClick={() => changeStatus(item, 'released')}
                            disabled={saving}
                            className="rounded-lg p-2 text-amber-300 hover:bg-slate-800 disabled:opacity-50"
                            aria-label={`Liberar reserva ${item.name}`}
                            title="Liberar reserva"
                          >
                            <LockOpen className="h-4 w-4" />
                          </button>
                        ) : item.status === 'released' ? (
                          <button
                            type="button"
                            onClick={() => changeStatus(item, 'active')}
                            disabled={saving}
                            className="rounded-lg p-2 text-emerald-300 hover:bg-slate-800 disabled:opacity-50"
                            aria-label={`Reactivar reserva ${item.name}`}
                            title="Reactivar reserva"
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                        ) : null}
                        {item.status !== 'consumed' ? (
                          <button
                            type="button"
                            onClick={() => remove(item)}
                            disabled={saving}
                            className="rounded-lg p-2 text-rose-300 hover:bg-slate-800 disabled:opacity-50"
                            aria-label={`Eliminar reserva ${item.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : (
                          <span className="px-2 text-xs text-slate-400">
                            Historial protegido
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
