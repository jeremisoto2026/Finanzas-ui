import { useEffect, useRef, useState } from 'react'
import { Ban, Pencil } from 'lucide-react'
import { haptic } from '@/lib/feedback'

const ACTION_WIDTH = 76
const OPEN_EVENT = 'finanzas:swipe-row-open'
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

/**
 * Fila que se desliza a la izquierda para mostrar «Editar» y «Anular», como en
 * Gmail. Solo con el dedo; con teclado y ratón se sigue editando al pulsar la
 * fila y se anula desde su formulario. Una sola fila abierta a la vez.
 */
export default function SwipeRow({
  rowId,
  className = '',
  disabled = false,
  onEdit,
  onAnular,
  anularLabel = 'Anular',
  children,
  ...rest
}) {
  const actionsWidth = ACTION_WIDTH * (onAnular ? 2 : 1)
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const gesture = useRef(null)
  const open = offset !== 0 && !dragging

  useEffect(() => {
    const closeOthers = (event) => {
      if (event.detail !== rowId) setOffset(0)
    }
    window.addEventListener(OPEN_EVENT, closeOthers)
    return () => window.removeEventListener(OPEN_EVENT, closeOthers)
  }, [rowId])

  useEffect(() => {
    if (!open) return undefined
    const closeOnOutside = (event) => {
      if (!event.target.closest?.(`[data-swipe-row="${rowId}"]`)) setOffset(0)
    }
    document.addEventListener('pointerdown', closeOnOutside)
    return () => document.removeEventListener('pointerdown', closeOnOutside)
  }, [open, rowId])

  const onTouchStart = (event) => {
    if (disabled || event.touches.length !== 1) return
    const touch = event.touches[0]
    gesture.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      base: offset,
      decided: false,
      horizontal: false,
    }
  }

  const onTouchMove = (event) => {
    const g = gesture.current
    if (!g) return
    const touch = event.touches[0]
    const dx = touch.clientX - g.startX
    const dy = touch.clientY - g.startY
    if (!g.decided) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      g.decided = true
      g.horizontal = Math.abs(dx) > Math.abs(dy)
      if (g.horizontal) setDragging(true)
    }
    if (!g.horizontal) return
    let next = g.base + dx
    // Más allá de los botones, resistencia elástica.
    if (next < -actionsWidth) next = -actionsWidth + (next + actionsWidth) / 3
    if (next > 0) next = next / 4
    setOffset(next)
  }

  const onTouchEnd = () => {
    const g = gesture.current
    gesture.current = null
    if (!g?.horizontal) return
    setDragging(false)
    const shouldOpen = offset < -actionsWidth / 2
    setOffset(shouldOpen ? -actionsWidth : 0)
    if (shouldOpen && g.base === 0) {
      haptic('light')
      window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: rowId }))
    }
  }

  const run = (action) => {
    setOffset(0)
    action?.()
  }

  return (
    <article
      data-swipe-row={rowId}
      data-collapse-id={rowId}
      className={'relative overflow-hidden ' + className}
      {...rest}
    >
      <div
        className="absolute inset-y-0 right-0 flex"
        style={{ width: actionsWidth }}
        aria-hidden={!open}
      >
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          onClick={() => run(onEdit)}
          className="flex flex-1 flex-col items-center justify-center gap-1 bg-slate-700 text-xs font-semibold text-slate-100"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
          Editar
        </button>
        {onAnular && (
          <button
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => run(onAnular)}
            className="flex flex-1 flex-col items-center justify-center gap-1 bg-rose-600 text-xs font-semibold text-white"
          >
            <Ban className="h-4 w-4" aria-hidden="true" />
            {anularLabel}
          </button>
        )}
      </div>
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onClickCapture={(event) => {
          // Con la fila abierta, el primer toque la cierra en vez de abrirla.
          if (offset !== 0) {
            event.preventDefault()
            event.stopPropagation()
            setOffset(0)
          }
        }}
        data-swipe-foreground
        className="relative flex min-w-0 items-center gap-3 bg-[var(--finance-bg)] py-3"
        style={{
          touchAction: 'pan-y',
          transform: offset ? `translateX(${offset}px)` : undefined,
          transition: dragging ? 'none' : `transform 300ms ${EASE}`,
        }}
      >
        {children}
      </div>
    </article>
  )
}
