import { celebrate, notifySuccess } from '@/lib/feedback'
import { useState } from 'react'
import {
  CalendarDays,
  Minus,
  MoreHorizontal,
  Plus,
  Target,
  Trophy,
} from 'lucide-react'
import { fromCents, toCents } from '@/lib/finance-core'
import { reservationGoalProgress } from '@/lib/reservation-goals'

const money = (value, currency = 'EUR') =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency,
  }).format(Number(value || 0))

const shortDate = (value) =>
  new Date(value + 'T00:00:00').toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

function parseAmountToCents(value) {
  const text = String(value || '')
    .trim()
    .replace(/\s/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const cents = toCents(text)
  return cents > 0 ? cents : null
}

function MoveMoneyPanel({ goal, item, mode, busy, onCancel, onConfirm }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const suggestions = [
    ...(mode === 'add' && goal.monthlyCents ? [goal.monthlyCents] : []),
    5000,
    10000,
  ]
    .filter((cents, index, list) => list.indexOf(cents) === index)
    .filter((cents) => mode === 'add' || cents < goal.savedCents)

  const submit = (event) => {
    event.preventDefault()
    const cents = parseAmountToCents(value)
    if (!cents) {
      setError('Escribe un importe mayor que cero, por ejemplo 50 o 12,50.')
      return
    }
    if (mode === 'remove' && cents >= goal.savedCents) {
      setError(
        'No puedes retirar todo el ahorro. Para recuperarlo entero, usa «Dar por terminada».',
      )
      return
    }
    setError('')
    onConfirm(mode === 'add' ? cents : -cents)
  }

  return (
    <form
      onSubmit={submit}
      className="mt-3 space-y-2.5 rounded-xl border border-white/[0.08] bg-slate-950/60 p-3"
    >
      <label className="block text-xs font-medium text-slate-300">
        {mode === 'add' ? '¿Cuánto añades a la meta?' : '¿Cuánto retiras?'}
        <div className="mt-1.5 flex items-center gap-2">
          <input
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="0,00"
            className="h-11 min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-3 text-base tabular-nums text-white outline-none focus:border-emerald-400"
          />
          <span className="text-sm text-slate-400">{item.currencyCode}</span>
        </div>
      </label>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((cents) => (
            <button
              key={cents}
              type="button"
              onClick={() =>
                setValue(String(fromCents(cents)).replace('.', ','))
              }
              className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              {money(fromCents(cents), item.currencyCode)}
              {mode === 'add' && cents === goal.monthlyCents
                ? ' · este mes'
                : ''}
            </button>
          ))}
        </div>
      )}
      {error && <p className="text-xs text-rose-300">{error}</p>}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-10 rounded-lg px-3 text-sm text-slate-300 hover:bg-slate-800"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 rounded-lg bg-emerald-500 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50"
        >
          {mode === 'add' ? 'Añadir' : 'Retirar'}
        </button>
      </div>
    </form>
  )
}

function GoalCard({ item, today, busy, onMove, onEdit, onFinish, onRemove }) {
  const [panel, setPanel] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const goal = reservationGoalProgress({
    amount: item.amount,
    goalAmount: item.goalAmount,
    goalDate: item.goalDate,
    today,
  })
  if (!goal) return null
  const currency = item.currencyCode
  const finished = item.status !== 'active'

  return (
    <article className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
      <div className="flex items-start gap-3">
        <span
          className={
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ' +
            (goal.reached
              ? 'bg-amber-400/15 text-amber-300'
              : 'bg-emerald-500/15 text-emerald-300')
          }
        >
          {goal.reached ? (
            <Trophy className="h-5 w-5" />
          ) : (
            <Target className="h-5 w-5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-slate-100">
            {item.name}
          </h3>
          <p className="truncate text-xs text-slate-400">
            {item.accountName}
            {finished ? ' · terminada' : ''}
          </p>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={'Más opciones de ' + item.name}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 z-10 mt-1 w-48 overflow-hidden rounded-xl border border-white/10 bg-slate-900 shadow-xl">
              {[
                ['Editar meta', () => onEdit(item)],
                finished
                  ? ['Reactivar meta', () => onFinish(item, 'active')]
                  : ['Dar por terminada', () => onFinish(item, 'released')],
                ['Eliminar', () => onRemove(item)],
              ].map(([label, action]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    action()
                  }}
                  className={
                    'block w-full px-3.5 py-2.5 text-left text-sm hover:bg-slate-800 ' +
                    (label === 'Eliminar' ? 'text-rose-300' : 'text-slate-200')
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3.5 flex items-baseline justify-between gap-2">
        <p className="text-xl font-bold tabular-nums text-slate-100">
          {money(fromCents(goal.savedCents), currency)}
          <span className="ml-1 text-sm font-medium text-slate-400">
            de {money(fromCents(goal.goalCents), currency)}
          </span>
        </p>
        <span
          className={
            'text-sm font-semibold tabular-nums ' +
            (goal.reached ? 'text-amber-300' : 'text-emerald-300')
          }
        >
          {goal.percent} %
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={'Progreso de ' + item.name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={goal.percent}
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800"
      >
        <div
          className={
            'h-full rounded-full ' +
            (goal.reached ? 'bg-amber-400' : 'bg-emerald-400')
          }
          style={{ width: goal.percent + '%' }}
        />
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
        {item.goalDate && (
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
        {goal.reached
          ? '¡Meta conseguida!'
          : goal.monthlyCents
            ? `Ahorra ${money(fromCents(goal.monthlyCents), currency)} al mes para llegar el ${shortDate(item.goalDate)}`
            : goal.overdue
              ? `La fecha (${shortDate(item.goalDate)}) ya pasó · faltan ${money(fromCents(goal.remainingCents), currency)}`
              : `Faltan ${money(fromCents(goal.remainingCents), currency)}`}
      </p>

      {!finished &&
        (panel ? (
          <MoveMoneyPanel
            goal={goal}
            item={item}
            mode={panel}
            busy={busy}
            onCancel={() => setPanel(null)}
            onConfirm={async (deltaCents) => {
              if (!(await onMove(item, deltaCents))) return
              setPanel(null)
              if (
                deltaCents > 0 &&
                !goal.reached &&
                goal.savedCents + deltaCents >= goal.goalCents
              ) {
                celebrate('¡Meta conseguida!')
              } else {
                notifySuccess(
                  deltaCents > 0 ? 'Añadido a la meta' : 'Retirado de la meta',
                )
              }
            }}
          />
        ) : (
          <div className="mt-3.5 flex gap-2">
            <button
              type="button"
              onClick={() => setPanel('add')}
              disabled={busy}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Aportar
            </button>
            <button
              type="button"
              onClick={() => setPanel('remove')}
              disabled={busy || goal.savedCents <= 1}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-white/10 px-4 text-sm font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              <Minus className="h-4 w-4" /> Retirar
            </button>
          </div>
        ))}
    </article>
  )
}

/** Metas de ahorro: reservas con objetivo, con aportaciones rápidas. */
export default function SavingsGoals({
  goals,
  today,
  busy,
  onMove,
  onEdit,
  onFinish,
  onRemove,
}) {
  if (!goals.length) return null
  return (
    <section aria-labelledby="savings-goals-heading" className="space-y-2.5">
      <h2
        id="savings-goals-heading"
        className="px-1 text-xs font-semibold text-slate-400"
      >
        Metas de ahorro
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {goals.map((item) => (
          <GoalCard
            key={item.id}
            item={item}
            today={today}
            busy={busy}
            onMove={onMove}
            onEdit={onEdit}
            onFinish={onFinish}
            onRemove={onRemove}
          />
        ))}
      </div>
    </section>
  )
}
