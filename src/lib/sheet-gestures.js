import { haptic } from '@/lib/feedback'

/**
 * Cerrar hojas inferiores arrastrando hacia abajo (solo móvil y táctil).
 *
 * Funciona con cualquier diálogo que en móvil se muestra como hoja
 * (`.fixed.inset-0.flex > [aria-modal]`) y con el menú «Más». La hoja sigue al
 * dedo; al soltar lejos o con un gesto rápido se cierra pulsando su propio botón
 * de cerrar (`[data-sheet-close]` o un botón «Cerrar…»). Si no tiene botón de
 * cerrar (pasos obligatorios), vuelve a su sitio.
 */

const SHEET_SELECTOR =
  '.fixed.inset-0.flex > [aria-modal="true"], .mobile-more-sheet'
const CLOSE_SELECTOR =
  '[data-sheet-close], button[aria-label^="Cerrar"], button[aria-label^="cerrar"]'
const HANDLE_ZONE_PX = 56
const START_SLOP_PX = 8
const CLOSE_DISTANCE_PX = 110
const CLOSE_VELOCITY = 0.5 // px/ms
const EASE_DRAWER = 'cubic-bezier(0.32, 0.72, 0, 1)'

const isMobile = () => window.matchMedia('(max-width: 639px)').matches
const reducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const isFormControl = (element) =>
  Boolean(
    element.closest(
      'input, textarea, select, [contenteditable="true"], [role="slider"], [data-no-sheet-drag]',
    ),
  )

function findCloseButton(sheet) {
  const candidates = sheet.querySelectorAll(CLOSE_SELECTOR)
  for (const button of candidates) {
    if (!button.disabled) return button
  }
  return null
}

export function installSheetGestures() {
  if (typeof window === 'undefined' || window.__finanzasSheetGestures) return
  window.__finanzasSheetGestures = true

  let state = null

  const reset = (sheet, animate = true) => {
    const backdrop = sheet.parentElement
    sheet.style.transition = animate
      ? `transform ${reducedMotion() ? 0 : 320}ms ${EASE_DRAWER}`
      : ''
    sheet.style.transform = ''
    if (backdrop) {
      backdrop.style.transition = animate ? 'opacity 200ms ease' : ''
      backdrop.style.opacity = ''
    }
    window.setTimeout(() => {
      sheet.style.transition = ''
      if (backdrop) backdrop.style.transition = ''
    }, 340)
  }

  const onTouchStart = (event) => {
    if (event.touches.length !== 1 || !isMobile()) return
    const target = event.target
    if (!(target instanceof Element)) return
    const sheet = target.closest(SHEET_SELECTOR)
    if (!sheet || isFormControl(target)) return

    const touch = event.touches[0]
    const rect = sheet.getBoundingClientRect()
    const inHandle = touch.clientY - rect.top <= HANDLE_ZONE_PX
    if (!inHandle && sheet.scrollTop > 0) return

    state = {
      sheet,
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      lastY: touch.clientY,
      lastTime: performance.now(),
      velocity: 0,
      dragging: false,
    }
  }

  const onTouchMove = (event) => {
    if (!state) return
    const touch = event.touches[0]
    const dx = touch.clientX - state.startX
    const dy = touch.clientY - state.startY

    if (!state.dragging) {
      if (Math.abs(dx) > Math.abs(dy) || dy < -START_SLOP_PX) {
        state = null
        return
      }
      if (dy < START_SLOP_PX) return
      if (state.sheet.scrollTop > 0) {
        state = null
        return
      }
      state.dragging = true
      state.sheet.style.transition = 'none'
    }

    event.preventDefault()
    const now = performance.now()
    const dt = Math.max(1, now - state.lastTime)
    state.velocity = (touch.clientY - state.lastY) / dt
    state.lastY = touch.clientY
    state.lastTime = now

    // Por encima de la posición inicial, resistencia elástica.
    const offset = dy > 0 ? dy : dy / 4
    // El fondo oscuro es el contenedor de la hoja: no se atenúa mientras se
    // arrastra (se atenuaría también la hoja); solo al cerrarse.
    state.sheet.style.transform = `translateY(${offset}px)`
  }

  const onTouchEnd = () => {
    if (!state) return
    const { sheet, dragging, velocity } = state
    const dy = state.lastY - state.startY
    state = null
    if (!dragging) return

    const shouldClose =
      dy > CLOSE_DISTANCE_PX || (velocity > CLOSE_VELOCITY && dy > 40)
    const closeButton = shouldClose ? findCloseButton(sheet) : null

    if (!closeButton) {
      reset(sheet)
      return
    }

    haptic('light')
    const duration = reducedMotion() ? 0 : 200
    sheet.style.transition = `transform ${duration}ms cubic-bezier(0.4, 0, 1, 1)`
    sheet.style.transform = 'translateY(100%)'
    const backdrop = sheet.parentElement
    if (backdrop && backdrop !== document.body) {
      backdrop.style.transition = `opacity ${duration}ms ease`
      backdrop.style.opacity = '0'
    }
    window.setTimeout(() => {
      closeButton.click()
      // Si el diálogo sigue abierto (por ejemplo, está guardando), vuelve a su sitio.
      window.setTimeout(() => {
        if (sheet.isConnected) reset(sheet)
      }, 50)
    }, duration)
  }

  document.addEventListener('touchstart', onTouchStart, { passive: true })
  document.addEventListener('touchmove', onTouchMove, { passive: false })
  document.addEventListener('touchend', onTouchEnd, { passive: true })
  document.addEventListener('touchcancel', onTouchEnd, { passive: true })
}
