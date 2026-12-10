import {
  previousPeriodName,
  previousPeriodSubject,
} from '@/lib/expense-periods'

const euros = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  useGrouping: 'always',
  currency: 'EUR',
})

/**
 * «▲ 12 % respecto al mes anterior» o, si el porcentaje se dispara,
 * «▲ 6.680,88 € más que el mes anterior». `upIsGood` pinta la subida en verde
 * (ingresos) o en rojo (gastos).
 */
export default function PeriodChange({ change, periodType, upIsGood }) {
  const good = change.up === upIsGood
  const tone = good ? 'text-emerald-400' : 'text-rose-300'
  const arrow = change.up ? '▲' : '▼'
  if (change.kind === 'amount') {
    return (
      <>
        <span className={tone}>
          {arrow} {euros.format(change.cents / 100)}
        </span>{' '}
        {change.up ? 'más' : 'menos'} que {previousPeriodSubject(periodType)}
      </>
    )
  }
  return (
    <>
      <span className={tone}>
        {arrow} {change.percent} %
      </span>{' '}
      respecto {previousPeriodName(periodType)}
    </>
  )
}
