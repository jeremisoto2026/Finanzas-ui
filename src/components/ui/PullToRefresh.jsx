import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { haptic } from '@/lib/feedback'

const TRIGGER_PX = 72
const MAX_PX = 110
const MIN_SPIN_MS = 650

/**
 * Tirar hacia abajo para actualizar (solo móvil y con el dedo).
 *
 * Funciona cuando la página está arriba del todo y no hay ninguna hoja abierta.
 * Recarga los datos compartidos (React Query), avisa al resto de la app y pulsa
 * el botón «Actualizar» de la pantalla actual si lo tiene.
 */
export default function PullToRefresh() {
  const queryClient = useQueryClient()
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const state = useRef(null)
  const refreshingRef = useRef(false)

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 1023px)')

    const onStart = (event) => {
      if (
        refreshingRef.current ||
        !mobile.matches ||
        event.touches.length !== 1
      )
        return
      if (window.scrollY > 0) return
      if (document.querySelector('[aria-modal="true"]')) return
      const target = event.target
      if (
        !(target instanceof Element) ||
        target.closest(
          '.app-bottom-nav, .app-topbar, input, textarea, select, [data-swipe-row], [data-no-pull-refresh]',
        )
      )
        return
      state.current = {
        startY: event.touches[0].clientY,
        startX: event.touches[0].clientX,
        pulling: false,
        distance: 0,
      }
    }

    const onMove = (event) => {
      const s = state.current
      if (!s) return
      const dy = event.touches[0].clientY - s.startY
      const dx = event.touches[0].clientX - s.startX
      if (!s.pulling) {
        if (dy < 10 || Math.abs(dx) > dy || window.scrollY > 0) {
          if (dy < -4 || Math.abs(dx) > 10) state.current = null
          return
        }
        s.pulling = true
        setDragging(true)
      }
      event.preventDefault()
      const distance = Math.min(MAX_PX, dy * 0.5)
      if (s.distance < TRIGGER_PX && distance >= TRIGGER_PX) haptic('selection')
      s.distance = distance
      setPull(distance)
    }

    const onEnd = async () => {
      const s = state.current
      state.current = null
      if (!s?.pulling) return
      setDragging(false)
      if (s.distance < TRIGGER_PX) {
        setPull(0)
        return
      }
      refreshingRef.current = true
      setRefreshing(true)
      setPull(TRIGGER_PX * 0.75)
      const started = Date.now()
      try {
        document
          .querySelector(
            'main button[aria-label="Actualizar"], main button[title="Actualizar"]',
          )
          ?.click()
        window.dispatchEvent(new Event('finanzas:attention-refresh'))
        await queryClient.invalidateQueries()
      } finally {
        const wait = Math.max(0, MIN_SPIN_MS - (Date.now() - started))
        window.setTimeout(() => {
          refreshingRef.current = false
          setRefreshing(false)
          setPull(0)
        }, wait)
      }
    }

    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: false })
    document.addEventListener('touchend', onEnd, { passive: true })
    document.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onEnd)
    }
  }, [queryClient])

  const visible = pull > 0 || refreshing
  const ready = pull >= TRIGGER_PX
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-[105] flex justify-center lg:hidden"
      style={{ top: 'calc(var(--finance-safe-area-top) + 0.5rem)' }}
    >
      {visible && (
        <span
          className={
            'flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-slate-800 shadow-xl shadow-black/40 ' +
            (ready || refreshing ? 'text-emerald-300' : 'text-slate-400')
          }
          style={{
            transform: `translateY(${pull - 24}px)`,
            opacity: Math.min(1, pull / 40),
            transition: dragging
              ? 'none'
              : 'transform 300ms cubic-bezier(0.32, 0.72, 0, 1), opacity 200ms ease',
          }}
        >
          <RefreshCw
            className={
              'h-[18px] w-[18px] ' + (refreshing ? 'animate-spin' : '')
            }
            style={
              refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }
            }
            aria-hidden="true"
          />
          {refreshing && <span className="sr-only">Actualizando…</span>}
        </span>
      )}
    </div>
  )
}
