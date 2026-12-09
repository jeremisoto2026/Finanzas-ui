import { useEffect, useRef, useState } from 'react'
import { subscribeFeedback } from '@/lib/feedback'

const VISIBLE_MS = 2600
const EXIT_MS = 200

/**
 * Aviso breve («Gasto registrado») con un ✓ que se dibuja. Puede llevar una
 * acción («Deshacer») con una línea que se va vaciando mientras dura, o ser
 * un aviso de error.
 */
export default function FeedbackToaster() {
  const [toast, setToast] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const timers = useRef([])

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
  }

  const hide = () => {
    clearTimers()
    setLeaving(true)
    timers.current.push(window.setTimeout(() => setToast(null), EXIT_MS))
  }

  useEffect(() => {
    const unsubscribe = subscribeFeedback(
      ({ message, tone = 'success', duration, action }) => {
        clearTimers()
        setLeaving(false)
        const visible = duration || VISIBLE_MS
        // Una clave nueva reinicia la animación aunque el texto se repita.
        setToast({ message, tone, action, visible, key: Date.now() })
        timers.current.push(
          window.setTimeout(() => setLeaving(true), visible),
          window.setTimeout(() => setToast(null), visible + EXIT_MS),
        )
      },
    )
    return () => {
      unsubscribe()
      clearTimers()
    }
  }, [])

  const error = toast?.tone === 'error'
  return (
    <div
      aria-live="polite"
      role="status"
      className="finance-toast-region pointer-events-none fixed inset-x-0 z-[150] flex justify-center px-4"
    >
      {toast && (
        <div
          key={toast.key}
          className={
            'finance-toast relative flex items-center gap-2.5 overflow-hidden rounded-full border bg-slate-800 py-2.5 pl-3 text-sm font-semibold text-slate-100 shadow-2xl shadow-black/50 ' +
            (error ? 'border-rose-400/30 ' : 'border-white/10 ') +
            (toast.action ? 'pointer-events-auto pr-1.5 ' : 'pr-4 ') +
            (leaving ? 'is-leaving' : '')
          }
        >
          <span
            className={
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full ' +
              (error
                ? 'bg-rose-400 text-rose-950'
                : 'bg-emerald-400 text-emerald-950')
            }
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {error ? (
                <path d="M12 6.5v7M12 17.5v.01" />
              ) : (
                <path
                  className="finance-toast-check"
                  d="M5 12.5l4.5 4.5L19 7.5"
                />
              )}
            </svg>
          </span>
          <span className="min-w-0">{toast.message}</span>
          {toast.action && (
            <>
              <button
                type="button"
                onClick={() => {
                  toast.action.run()
                  hide()
                }}
                className="ml-1 min-h-9 rounded-full px-3.5 text-sm font-bold text-emerald-300 active:bg-white/10"
              >
                {toast.action.label}
              </button>
              <span
                aria-hidden="true"
                className="finance-toast-timer absolute inset-x-0 bottom-0 h-0.5 origin-left bg-emerald-400/60"
                style={{ animationDuration: toast.visible + 'ms' }}
              />
            </>
          )}
        </div>
      )}
    </div>
  )
}
