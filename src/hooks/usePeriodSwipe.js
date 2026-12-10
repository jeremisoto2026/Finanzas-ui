import { useRef, useState } from 'react'
import { haptic } from '@/lib/feedback'

const TRIGGER_PX = 56

/**
 * Deslizar el resumen del periodo con el dedo: a la derecha va al periodo
 * anterior y a la izquierda al siguiente (si existe). El resumen sigue al dedo
 * con resistencia y vuelve a su sitio al soltar. Los botones ‹ › siguen ahí.
 */
export function usePeriodSwipe({ onPrevious, onNext, canGoNext }) {
  const start = useRef(null)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)

  const handlers = {
    onTouchStart(event) {
      if (event.touches.length !== 1) return
      const touch = event.touches[0]
      start.current = { x: touch.clientX, y: touch.clientY, horizontal: null }
    },
    onTouchMove(event) {
      const s = start.current
      if (!s) return
      const dx = event.touches[0].clientX - s.x
      const dy = event.touches[0].clientY - s.y
      if (s.horizontal === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        s.horizontal = Math.abs(dx) > Math.abs(dy) * 1.2
        if (s.horizontal) setDragging(true)
      }
      if (!s.horizontal) return
      // Hacia un periodo que no existe (el futuro) cuesta más moverlo.
      const blocked = dx < 0 && !canGoNext
      const resisted =
        Math.sign(dx) * Math.min(80, Math.abs(dx) * (blocked ? 0.15 : 0.45))
      if (
        Math.abs(offset) < TRIGGER_PX * 0.45 &&
        Math.abs(resisted) >= TRIGGER_PX * 0.45 &&
        !blocked
      ) {
        haptic('selection')
      }
      setOffset(resisted)
      s.dx = dx
    },
    onTouchEnd() {
      const s = start.current
      start.current = null
      setDragging(false)
      setOffset(0)
      if (!s?.horizontal) return
      if (s.dx >= TRIGGER_PX) onPrevious()
      else if (s.dx <= -TRIGGER_PX && canGoNext) onNext()
    },
  }
  handlers.onTouchCancel = handlers.onTouchEnd

  const style = {
    transform: offset ? `translateX(${offset}px)` : undefined,
    transition: dragging
      ? 'none'
      : 'transform 360ms cubic-bezier(0.32, 0.72, 0, 1)',
    touchAction: 'pan-y',
  }
  return { handlers, style }
}
