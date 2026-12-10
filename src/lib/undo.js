import { haptic } from '@/lib/feedback'

const FEEDBACK_EVENT = 'finanzas:feedback'
export const UNDO_WINDOW_MS = 5000

const pending = new Map()
let nextId = 1

/**
 * Acción que se puede deshacer durante unos segundos («Gasto anulado ·
 * Deshacer»). La interfaz ya la muestra hecha; `commit` la envía al servidor
 * cuando se acaba el tiempo. Si se pulsa Deshacer, se llama a `undo` y no se
 * envía nada. Si el servidor falla, se llama a `onError` para devolverlo todo.
 *
 * Si la app pasa a segundo plano o se cierra, se envían en ese momento las
 * acciones pendientes para no perderlas.
 */
export function scheduleWithUndo({ message, commit, undo, onError }) {
  const id = nextId++
  const run = async () => {
    if (!pending.has(id)) return
    window.clearTimeout(pending.get(id).timer)
    pending.delete(id)
    try {
      await commit()
      window.dispatchEvent(new Event('finanzas:data-changed'))
    } catch (error) {
      haptic('error')
      onError?.(error)
    }
  }
  pending.set(id, { run, undo, timer: window.setTimeout(run, UNDO_WINDOW_MS) })
  installFlushOnHide()
  haptic('success')
  window.dispatchEvent(
    new CustomEvent(FEEDBACK_EVENT, {
      detail: {
        message,
        tone: 'success',
        duration: UNDO_WINDOW_MS,
        action: { label: 'Deshacer', run: () => undoPending(id) },
      },
    }),
  )
  return id
}

export function undoPending(id) {
  const item = pending.get(id)
  if (!item) return false
  window.clearTimeout(item.timer)
  pending.delete(id)
  haptic('light')
  item.undo?.()
  return true
}

/** Envía ya todo lo pendiente (al salir de la app). */
export function flushPendingUndo() {
  for (const item of [...pending.values()]) item.run()
}

let flushInstalled = false
function installFlushOnHide() {
  if (flushInstalled || typeof document === 'undefined') return
  flushInstalled = true
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingUndo()
  })
  window.addEventListener('pagehide', flushPendingUndo)
}
