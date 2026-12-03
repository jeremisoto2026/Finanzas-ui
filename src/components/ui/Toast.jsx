import { useEffect } from 'react'
import { AlertCircle, X } from 'lucide-react'

/** Aviso accesible y reutilizable para errores puntuales. */
export default function Toast({ message, onDismiss, duration = 6000 }) {
  useEffect(() => {
    if (!message || !duration) return undefined
    const timeoutId = window.setTimeout(() => onDismiss?.(), duration)
    return () => window.clearTimeout(timeoutId)
  }, [message, duration, onDismiss])

  if (!message) return null

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex items-start justify-between gap-3 rounded-xl border border-rose-700/60 bg-rose-950/30 px-4 py-3 text-sm text-rose-200 shadow-lg"
    >
      <span className="flex min-w-0 items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar aviso"
        className="shrink-0 rounded-md p-1 text-rose-100 hover:bg-rose-900/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
