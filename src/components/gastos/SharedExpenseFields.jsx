import { Users } from 'lucide-react'
import { formatEuros } from '@/components/gastos/expense-format'
import { parsePeople, splitExpense } from '@/lib/shared-expense'

/**
 * «Pagué yo, pero es compartido»: tu parte cuenta como gasto y la de cada
 * persona queda en «Me deben» desde la misma cuenta.
 */
export default function SharedExpenseFields({ value, amount, onChange }) {
  const people = parsePeople(value)
  const split = splitExpense(Math.round(Number(amount || 0) * 100), people)
  return (
    <details
      className="mt-4 rounded-xl border border-white/[0.06] bg-slate-950/40 p-3.5"
      open={Boolean(value)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 text-sm font-medium text-slate-200">
        <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
        <span className="flex-1">Gasto compartido</span>
        <span className="text-xs text-slate-500">Opcional</span>
      </summary>
      <label className="mt-2 block text-sm text-slate-300">
        ¿Con quién lo compartes?
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Ana, Luis…"
          autoComplete="off"
          className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
      </label>
      {split ? (
        <p className="mt-2 text-sm text-slate-300" aria-live="polite">
          A partes iguales: tu parte es{' '}
          <strong className="tabular-nums text-white">
            {formatEuros(split.mineCents / 100)}
          </strong>
          . {people.length === 1 ? people[0] : 'Cada uno'} te deberá{' '}
          <strong className="tabular-nums text-white">
            {formatEuros(split.shares[0].cents / 100)}
          </strong>{' '}
          y lo verás en «Me deben».
        </p>
      ) : (
        <p className="mt-2 text-xs text-slate-500">
          Escribe los nombres separados por comas. Se reparte a partes iguales
          contigo incluido.
        </p>
      )}
    </details>
  )
}
