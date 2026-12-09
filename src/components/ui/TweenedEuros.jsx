import { useTweenedNumber } from '@/hooks/useTweenedNumber'

const euros = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  useGrouping: 'always',
  currency: 'EUR',
})

/** Importe en euros que pasa con suavidad al nuevo valor cuando cambia. */
export default function TweenedEuros({ value, prefix = '' }) {
  const shown = useTweenedNumber(Number(value || 0), 500)
  const rounded = Number.isFinite(shown) ? Math.round(shown * 100) / 100 : 0
  return (
    <>
      {prefix}
      {euros.format(rounded)}
    </>
  )
}
