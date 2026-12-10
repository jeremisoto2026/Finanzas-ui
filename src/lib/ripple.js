/**
 * Onda de Android (ripple) al tocar botones con el dedo.
 *
 * Solo con toque (no con ratón ni teclado). La onda vive en una capa recortada
 * dentro del botón, así que no cambia su tamaño ni su contenido. Se omite en
 * botones con `data-no-ripple`, en controles muy pequeños y si el usuario prefiere
 * menos movimiento.
 */

const TARGET_SELECTOR =
  'button, [role="button"], [role="tab"], [role="menuitem"]'

export function installRipple() {
  if (typeof window === 'undefined' || window.__finanzasRipple) return
  window.__finanzasRipple = true

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType !== 'touch' || reduced.matches) return
      const target =
        event.target instanceof Element
          ? event.target.closest(TARGET_SELECTOR)
          : null
      if (!target || target.disabled || target.closest('[data-no-ripple]'))
        return

      const rect = target.getBoundingClientRect()
      if (rect.width < 28 || rect.height < 28) return

      const style = window.getComputedStyle(target)
      if (style.position === 'static') {
        // Un botón estático con hijos posicionados podría descolocarse: sin onda.
        if (target.querySelector('.absolute, .fixed')) return
        target.style.position = 'relative'
      }

      const host = document.createElement('span')
      host.className = 'finance-ripple-host'
      host.setAttribute('aria-hidden', 'true')
      const wave = document.createElement('span')
      wave.className = 'finance-ripple'
      const size = Math.hypot(rect.width, rect.height) * 2
      wave.style.width = wave.style.height = `${size}px`
      wave.style.left = `${event.clientX - rect.left - size / 2}px`
      wave.style.top = `${event.clientY - rect.top - size / 2}px`
      host.appendChild(wave)
      target.appendChild(host)

      const release = () => {
        wave.classList.add('is-released')
        window.setTimeout(() => host.remove(), 420)
        target.removeEventListener('pointerup', release)
        target.removeEventListener('pointercancel', release)
        target.removeEventListener('pointerleave', release)
      }
      target.addEventListener('pointerup', release)
      target.addEventListener('pointercancel', release)
      target.addEventListener('pointerleave', release)
      // Por si el botón desaparece antes de soltar el dedo.
      window.setTimeout(() => host.isConnected && release(), 1500)
    },
    { passive: true },
  )
}
