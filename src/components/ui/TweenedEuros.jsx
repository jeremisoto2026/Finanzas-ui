import { useTweenedNumber } from '@/hooks/useTweenedNumber'

const formatters = new Map()
function formatterFor(currency) {
  if (!formatters.has(currency)) {
    formatters.set(
      currency,
      new Intl.NumberFormat('es-ES', {
        style: 'currency',
        useGrouping: 'always',
        currency,
      }),
    )
  }
  return formatters.get(currency)
}

/**
 * Importe que pasa con suavidad al nuevo valor cuando cambia (no al aparecer).
 * Por defecto en euros; `currency` acepta cualquier divisa ISO.
 */
export default function TweenedEuros({ value, prefix = '', currency = 'EUR' }) {
  const shown = useTweenedNumber(Number(value || 0), 500)
  const rounded = Number.isFinite(shown) ? Math.round(shown * 100) / 100 : 0
  return (
    <>
      {prefix}
      {formatterFor(currency).format(rounded)}
    </>
  )
}
