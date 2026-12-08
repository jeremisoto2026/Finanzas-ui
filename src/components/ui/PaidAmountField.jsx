import {
  describeAmountDifference,
  parsePaidAmount,
} from '@/lib/fixed-payment-amounts'

const TONE_CLASS = {
  equal: 'text-slate-400',
  less: 'text-emerald-300',
  more: 'text-amber-300',
}

/** Casilla para el importe que se pagó de verdad, comparado con lo previsto. */
export default function PaidAmountField({
  id,
  value,
  plannedAmount,
  onChange,
  className = '',
}) {
  const paid = parsePaidAmount(value)
  const difference =
    paid === null ? null : describeAmountDifference(paid, plannedAmount)
  const invalid = String(value ?? '').trim() !== '' && paid === null

  return (
    <label className="block text-sm text-slate-300" htmlFor={id}>
      Importe pagado
      <span className="relative mt-1.5 block">
        <input
          id={id}
          required
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={invalid}
          aria-describedby={`${id}-hint`}
          className={
            'w-full rounded-xl border bg-slate-950 py-2.5 pl-3 pr-9 text-sm text-white outline-none focus:border-emerald-500 ' +
            (invalid ? 'border-rose-500/70 ' : 'border-white/10 ') +
            className
          }
          placeholder="0,00"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-500">
          €
        </span>
      </span>
      <span id={`${id}-hint`} className="mt-1 block text-xs">
        {invalid ? (
          <span className="text-rose-300">
            Escribe un importe mayor que cero, con hasta dos decimales.
          </span>
        ) : difference ? (
          <span className={TONE_CLASS[difference.tone]}>{difference.text}</span>
        ) : (
          <span className="text-slate-500">
            Cámbialo si pagaste una cantidad distinta de la prevista.
          </span>
        )}
      </span>
    </label>
  )
}
