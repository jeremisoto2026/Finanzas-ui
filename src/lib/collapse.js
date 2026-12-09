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

/**
 * Resalta un momento la fila de un movimiento recién guardado (brillo verde
 * para ingresos, rojo para gastos) para que se vea dónde ha quedado. Espera a
 * que la fila aparezca en pantalla; si no aparece (otro mes, filtro), no hace
 * nada.
 */
export function highlightRow(id, tone = 'expense') {
  if (typeof document === 'undefined' || id == null) return
  let attempts = 0
  const tryHighlight = () => {
    const element = document.querySelector(
      `[data-collapse-id="${CSS.escape(String(id))}"]`,
    )
    if (!element) {
      if (attempts++ < 20) window.requestAnimationFrame(tryHighlight)
      return
    }
    element.classList.remove('finance-row-new', 'finance-row-new--income')
    // Fuerza el cálculo para poder repetir la animación en la misma fila.
    void element.offsetWidth
    element.classList.add(
      'finance-row-new',
      ...(tone === 'income' ? ['finance-row-new--income'] : []),
    )
    const rect = element.getBoundingClientRect()
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      element.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }
    window.setTimeout(
      () =>
        element.classList.remove('finance-row-new', 'finance-row-new--income'),
      1800,
    )
  }
  window.requestAnimationFrame(tryHighlight)
}

/**
 * Pliega la tarjeta de un movimiento por revisar que se acaba de resolver y,
 * si después sigue en la lista (la recarga no la quitó), la devuelve a su
 * tamaño para no dejar un hueco invisible.
 */
export async function collapseThen(id, reload) {
  await collapseRow(id)
  try {
    await reload()
  } finally {
    const element =
      typeof document !== 'undefined' &&
      document.querySelector(`[data-collapse-id="${CSS.escape(String(id))}"]`)
    if (element) {
      for (const prop of [
        'height',
        'overflow',
        'transition',
        'opacity',
        'paddingTop',
        'paddingBottom',
      ]) {
        element.style[prop] = ''
      }
    }
  }
}
