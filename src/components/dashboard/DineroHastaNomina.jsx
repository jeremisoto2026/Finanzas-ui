import { ChevronRight, Sparkles, Wallet } from 'lucide-react'
import { useAffordability } from '@/hooks/useAffordability'
import { moneyFromCents } from '@/lib/affordability-text'

// Tarjeta de Inicio: cuánto se puede gastar hasta la nómina y acceso a
// «¿Me lo puedo permitir?». Si faltan datos, se queda solo el acceso.
export default function DineroHastaNomina({ onNavigate }) {
  const { base, loading, error } = useAffordability()
  const open = () => onNavigate?.('Me lo puedo permitir')
  const ready = !loading && !error && base && base.accountCount > 0
  const perDay = ready ? Math.max(0, Math.floor(base.freeCents / base.days)) : 0

  return (
    <section aria-label="Dinero para gastar" className="space-y-2">
      {loading && <div className="finance-skeleton h-[84px] rounded-2xl" />}
      {ready && (
        <button
          type="button"
          onClick={open}
          className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.06] bg-slate-900 p-4 text-left transition-colors hover:bg-slate-800/70"
        >
          <span
            className={
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ' +
              (base.freeCents >= 0
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-rose-500/15 text-rose-300')
            }
          >
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-slate-400">
              {base.byPayday
                ? 'Puedes gastar hasta la nómina'
                : 'Puedes gastar hasta fin de mes'}
            </span>
            <span
              className={
                'block text-2xl font-semibold tabular-nums ' +
                (base.freeCents >= 0 ? 'text-slate-50' : 'text-rose-300')
              }
            >
              {moneyFromCents(base.freeCents)}
            </span>
            <span className="block text-xs text-slate-500">
              {base.freeCents > 0
                ? 'Unos ' +
                  moneyFromCents(perDay) +
                  ' al día durante ' +
                  base.days +
                  (base.days === 1 ? ' día' : ' días')
                : 'Ya tienes comprometido todo tu dinero libre'}
            </span>
          </span>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-slate-500"
            aria-hidden="true"
          />
        </button>
      )}
      <button
        type="button"
        onClick={open}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] px-3 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800"
      >
        <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
        ¿Me lo puedo permitir?
      </button>
    </section>
  )
}
