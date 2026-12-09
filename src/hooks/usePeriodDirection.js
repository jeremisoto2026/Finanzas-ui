import { useRef } from 'react'

/**
 * Hacia dónde se ha movido el periodo desde el render anterior: 'forward' si
 * se avanza (fecha posterior), 'back' si se retrocede y 'none' si no cambió o
 * cambió el tipo de periodo. Las fechas van en formato AAAA-MM-DD.
 */
export function usePeriodDirection(periodType, periodAnchor) {
  const previous = useRef({ periodType, periodAnchor })
  const direction = useRef('none')
  const last = previous.current
  if (last.periodType !== periodType) {
    direction.current = 'none'
  } else if (last.periodAnchor !== periodAnchor) {
    direction.current = periodAnchor > last.periodAnchor ? 'forward' : 'back'
  }
  previous.current = { periodType, periodAnchor }
  return direction.current
}
