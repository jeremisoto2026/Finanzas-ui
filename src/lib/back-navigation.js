// Botón «atrás» de Android. MainActivity pregunta a la app antes de salir
// (window.__finanzasBack); si devuelve true, la app lo ha usado para cerrar algo
// o volver a la pantalla anterior y no se sale.

const escape = () =>
  new KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    cancelable: true,
  })

const visible = (element) =>
  element instanceof HTMLElement && element.getClientRects().length > 0

// Botones «Cerrar…» que no cierran la ventana abierta.
const NOT_A_DIALOG_CLOSE = new Set(['Cerrar sesión', 'Cerrar aviso'])

/** Cierra el desplegable, calendario o ventana que esté encima. */
export function closeTopLayer(root = document) {
  const menu = Array.from(root.querySelectorAll('.finance-select-menu'))
    .filter(visible)
    .pop()
  if (menu) {
    const target = menu.querySelector('[role="option"]') || menu
    target.dispatchEvent(escape())
    return true
  }

  const dialogs = Array.from(
    root.querySelectorAll(
      '[aria-modal="true"], [data-finance-date-picker-dialog="true"]',
    ),
  ).filter(visible)
  const dialog = dialogs.pop()
  if (!dialog) return false

  const close = Array.from(
    dialog.querySelectorAll('button[aria-label^="Cerrar"]'),
  ).find(
    (button) =>
      visible(button) &&
      !button.disabled &&
      !NOT_A_DIALOG_CLOSE.has(button.getAttribute('aria-label')),
  )
  if (close) close.click()
  else {
    ;(root.activeElement || dialog).dispatchEvent(escape())
    root.dispatchEvent(escape())
  }
  return true
}

/** Historial de pantallas en memoria para volver con «atrás». */
export function createPageHistory(home = 'Dashboard', limit = 20) {
  let stack = []
  return {
    visit(from, to) {
      if (!from || from === to) return
      if (to === home) {
        stack = []
        return
      }
      stack = [...stack.filter((page) => page !== to), from].slice(-limit)
    },
    back(current) {
      if (current === home) return null
      let previous = stack.pop()
      while (previous === current) previous = stack.pop()
      return previous || home
    },
  }
}
