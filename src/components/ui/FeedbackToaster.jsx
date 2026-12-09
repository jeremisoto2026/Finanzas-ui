import { useEffect, useRef, useState } from 'react'
import { subscribeFeedback } from '@/lib/feedback'

const VISIBLE_MS = 2600
const EXIT_MS = 200

/** Aviso breve de confirmación («Gasto registrado») con un ✓ que se dibuja. */
export default function FeedbackToaster() {
  const [toast, setToast] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const timers = useRef([])

  useEffect(() => {
    const clearTimers = () => {
      timers.current.forEach((id) => window.clearTimeout(id))
      timers.current = []
    }
    const unsubscribe = subscribeFeedback(({ message }) => {
      clearTimers()
      setLeaving(false)
      // Una clave nueva reinicia la animación aunque el texto se repita.
      setToast({ message, key: Date.now() })
      timers.current.push(
        window.setTimeout(() => setLeaving(true), VISIBLE_MS),
        window.setTimeout(() => setToast(null), VISIBLE_MS + EXIT_MS),
      )
    })
    return () => {
      unsubscribe()
      clearTimers()
    }
  }, [])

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
            'finance-toast flex items-center gap-2.5 rounded-full border border-white/10 bg-slate-800 py-2.5 pl-3 pr-4 text-sm font-semibold text-slate-100 shadow-2xl shadow-black/50 ' +
            (leaving ? 'is-leaving' : '')
          }
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-400 text-emerald-950">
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
              <path
                className="finance-toast-check"
                d="M5 12.5l4.5 4.5L19 7.5"
              />
            </svg>
          </span>
          {toast.message}
        </div>
      )}
    </div>
  )
}
