/**
 * Al tocar una fila de movimiento, el formulario que se abre nace de esa fila:
 * empieza con su tamaño y posición y crece hasta ocupar su sitio. Se recorta
 * (clip-path) en vez de estirarse, para que el texto no se deforme.
 *
 * Funciona para cualquier hoja (`[aria-modal="true"]`) que se abra justo
 * después de tocar un `[data-swipe-row]`.
 */
const ORIGIN_TTL_MS = 700
let origin = null

function rememberOrigin(event) {
  const row =
    event.target instanceof Element && event.target.closest('[data-swipe-row]')
  if (!row) return
  origin = { rect: row.getBoundingClientRect(), at: performance.now() }
}

function growFromOrigin(panel) {
  if (!origin || performance.now() - origin.at > ORIGIN_TTL_MS) return
  const from = origin.rect
  origin = null
  const to = panel.getBoundingClientRect()
  if (!to.width || !to.height) return
  const dy = from.top - to.top
  const left = Math.max(0, from.left - to.left)
  const right = Math.max(0, to.right - from.right)
  const bottom = Math.max(0, to.height - from.height)
  panel.animate(
    [
      {
        transform: `translateY(${dy}px)`,
        clipPath: `inset(0px ${right}px ${bottom}px ${left}px round 12px)`,
        opacity: 0.6,
      },
      {
        transform: 'translateY(0)',
        clipPath: 'inset(0px 0px 0px 0px round 16px)',
        opacity: 1,
      },
    ],
    { duration: 380, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
  )
}

export function installSheetOrigin() {
  if (typeof document === 'undefined' || !('MutationObserver' in window)) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  document.addEventListener('click', rememberOrigin, true)
  const observer = new MutationObserver((mutations) => {
    if (!origin) return
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (!(node instanceof Element)) continue
        const panel = node.matches('[aria-modal="true"]')
          ? node
          : node.querySelector('[aria-modal="true"]')
        if (panel) {
          growFromOrigin(panel)
          return
        }
      }
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
}
