// Textos de «¿Me lo puedo permitir?».
import { fromCents } from './finance-core.js'

export const moneyFromCents = (cents) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(fromCents(Math.round(Number(cents) || 0)))

export function dayLabel(key) {
  const [year, month, day] = String(key).split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
  })
}

export function monthLabel(key) {
  const [year, month] = String(key).split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('es-ES', {
    month: 'long',
  })
}

/** «hasta tu próxima nómina (1 de enero)» o «hasta fin de mes». */
export function horizonText(base) {
  return base.byPayday
    ? 'hasta tu próxima nómina (' + dayLabel(base.horizon) + ')'
    : 'hasta fin de mes'
}

export const VERDICT_TITLES = {
  bien: 'Sí, te lo puedes permitir',
  justo: 'Llegas, pero muy justo',
  no: 'Hoy no llegas',
}

export const VERDICT_CHIPS = {
  bien: 'Llegas bien',
  justo: 'Justo',
  no: 'No llegas',
}

export function verdictSummary(base, result) {
  const until = horizonText(base)
  if (result.remainingCents < 0)
    return (
      'Pagándolo hoy de una vez te faltarían ' +
      moneyFromCents(-result.remainingCents) +
      ' ' +
      until +
      '.'
    )
  return (
    'Después de la compra te quedarían ' +
    moneyFromCents(result.remainingCents) +
    ' libres ' +
    until +
    '.'
  )
}

/** Nombres de pagos para la línea de ayuda, como «Alquiler, luz y plazo del iPhone». */
export function joinNames(names, max = 3) {
  const unique = [...new Set(names.filter(Boolean))]
  if (!unique.length) return ''
  const shown = unique.slice(0, max)
  const rest = unique.length - shown.length
  if (rest > 0) return shown.join(', ') + ' y ' + rest + ' más'
  if (shown.length === 1) return shown[0]
  return shown.slice(0, -1).join(', ') + ' y ' + shown[shown.length - 1]
}
