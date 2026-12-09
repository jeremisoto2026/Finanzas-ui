import { HandCoins } from 'lucide-react'
import { formatEuros } from '@/components/ingresos/income-format'
import { remainingAfter, repaymentProblem } from '@/lib/debt-repayment'

/**
 * Propuesta dentro del formulario de ingreso: «¿Es Ana devolviéndote dinero?».
 * Si se acepta, el ingreso se guarda como cobro de esa deuda.
 */
export default function DebtRepaymentSuggestion({
  debt,
  amount,
  accepted,
  onToggle,
}) {
  if (!debt) return null
  const problem = Number(amount) > 0 ? repaymentProblem(amount, debt) : ''
  const remaining = remainingAfter(amount || 0, debt)
  return (
    <div className="finance-pop-in mt-4 rounded-xl border border-sky-400/25 bg-sky-500/[0.07] p-3.5">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
          <HandCoins className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">
            ¿Es {debt.personName} devolviéndote dinero?
          </p>
          <p className="mt-0.5 text-sm text-slate-300">
            Te debe{' '}
            <span className="tabular-nums">
              {formatEuros(debt.outstandingAmount)}
            </span>
            {debt.description ? ` · ${debt.description}` : ''}.
          </p>
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-100">
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => onToggle(event.target.checked)}
              className="h-5 w-5 shrink-0 accent-emerald-500"
            />
            <span>
              Restarlo de lo que te debe
              {accepted && Number(amount) > 0 && !problem && (
                <span className="block text-xs text-slate-400">
                  {remaining > 0
                    ? `Le quedarán ${formatEuros(remaining)} por devolver.`
                    : 'Con esto queda saldada.'}
                </span>
              )}
            </span>
          </label>
          {accepted && problem === 'exceeds' && (
            <p role="alert" className="mt-2 text-xs text-amber-200">
              Es más de lo que te debe. Apunta como devolución{' '}
              {formatEuros(debt.outstandingAmount)} y el resto como un ingreso
              aparte.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
