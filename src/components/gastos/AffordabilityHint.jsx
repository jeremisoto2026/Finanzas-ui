import { useMemo } from 'react'
import { AlertTriangle } from 'lucide-react'
import { madridToday, useAffordability } from '@/hooks/useAffordability'
import { evaluatePurchase } from '@/lib/affordability'
import { horizonText, moneyFromCents } from '@/lib/affordability-text'
import { toCents } from '@/lib/finance-core'
import { setPageDraft } from '@/lib/page-drafts'

// Los gastos pequeños no avisan nunca, para no molestar en el día a día.
const MIN_HINT_CENTS = 5000

function amountCents(value) {
  try {
    const cents = toCents(String(value || '').trim())
    return cents > 0 ? cents : 0
  } catch {
    return 0
  }
}

/** Aviso al apuntar un gasto grande que te deja sin margen. No impide guardarlo. */
export default function AffordabilityHint({ amount, concept, date }) {
  const { base } = useAffordability()
  const cents = amountCents(amount)
  const isUpcoming = !date || String(date).slice(0, 10) >= madridToday()
  const result = useMemo(
    () =>
      base && base.accountCount > 0 && cents >= MIN_HINT_CENTS && isUpcoming
        ? evaluatePurchase(base, cents)
        : null,
    [base, cents, isUpcoming],
  )
  if (!result || result.verdict === 'bien') return null

  const open = () => {
    setPageDraft('affordability', {
      amountCents: cents,
      concept: String(concept || '').trim(),
    })
    window.dispatchEvent(
      new CustomEvent('finanzas:open-page', { detail: 'Me lo puedo permitir' }),
    )
  }
  const text =
    result.remainingCents < 0
      ? 'Con este gasto te faltarían ' +
        moneyFromCents(-result.remainingCents) +
        ' ' +
        horizonText(base) +
        '.'
      : 'Con este gasto te quedarían solo ' +
        moneyFromCents(result.remainingCents) +
        ' libres ' +
        horizonText(base) +
        '.'

  return (
    <div
      role="status"
      className="flex items-start md:col-span-2 gap-2.5 rounded-xl border border-amber-400/30 bg-amber-500/[0.08] p-3 text-amber-300"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 text-sm font-normal">
        <p className="text-slate-200">{text}</p>
        <button
          type="button"
          onClick={open}
          className="mt-1 min-h-8 font-semibold text-amber-300 hover:text-amber-200"
        >
          Ver otras formas de pagarlo →
        </button>
      </div>
    </div>
  )
}
