/**
 * Encoge una fila hasta desaparecer (altura y opacidad) antes de quitarla de la
 * lista, para que las de abajo suban a ocupar su sitio en vez de saltar.
 * Devuelve una promesa que se resuelve al terminar (o al momento si no hay fila
 * o el usuario prefiere menos movimiento).
 */
export function collapseRow(id, duration = 240) {
  if (typeof document === 'undefined') return Promise.resolve()
  const element = document.querySelector(
    `[data-collapse-id="${CSS.escape(String(id))}"]`,
  )
  const reduced = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  )?.matches
  if (!element || reduced) return Promise.resolve()

  const height = element.getBoundingClientRect().height
  element.style.height = `${height}px`
  element.style.overflow = 'hidden'
  // Fuerza el cálculo antes de animar.
  void element.offsetHeight
  element.style.transition = `height ${duration}ms cubic-bezier(0.32, 0.72, 0, 1), opacity ${duration * 0.6}ms ease, padding ${duration}ms ease, border-color ${duration}ms ease`
  element.style.height = '0px'
  element.style.opacity = '0'
  element.style.paddingTop = '0px'
  element.style.paddingBottom = '0px'
  return new Promise((resolve) => window.setTimeout(resolve, duration))
}
