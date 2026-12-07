import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'

const pad = (n) => String(n).padStart(2, '0')
const keyOf = (d) =>
  d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
const parse = (value, mode) => {
  if (!value) return null
  const p = String(value).split('-').map(Number)
  if (mode === 'month' && p.length === 2) return new Date(p[0], p[1] - 1, 1)
  if (p.length !== 3) return null
  const d = new Date(p[0], p[1] - 1, p[2])
  return Number.isNaN(d.getTime()) ? null : d
}
const label = (d, mode) =>
  d
    ? d.toLocaleDateString(
        'es-ES',
        mode === 'month'
          ? { month: 'long', year: 'numeric' }
          : { day: '2-digit', month: 'short', year: 'numeric' },
      )
    : ''

export default function FinanceDatePicker({
  value = '',
  onChange,
  type = 'date',
  min,
  max,
  required,
  disabled,
  className = '',
  placeholder,
  id,
  name,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}) {
  const mode = type === 'month' ? 'month' : 'date'
  const dialogTitleId = useId()
  const triggerRef = useRef(null)
  const dialogRef = useRef(null)
  const closeButtonRef = useRef(null)
  const selected = parse(value, mode)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(selected || new Date())
  const [yearsOpen, setYearsOpen] = useState(false)
  const monthNames = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) =>
        new Date(2024, i, 1).toLocaleDateString('es-ES', { month: 'long' }),
      ),
    [],
  )
  const first = new Date(view.getFullYear(), view.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const count = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
  const years = Array.from(
    { length: 21 },
    (_, i) => view.getFullYear() - 10 + i,
  )
  const minDate = parse(min, mode),
    maxDate = parse(max, mode)
  const blocked = (d) => (minDate && d < minDate) || (maxDate && d > maxDate)
  const emit = (d) => {
    onChange?.({
      target: {
        value:
          mode === 'month'
            ? d.getFullYear() + '-' + pad(d.getMonth() + 1)
            : keyOf(d),
        name,
      },
    })
    setOpen(false)
  }
  const show = () => {
    if (!disabled) {
      setView(selected || new Date())
      setYearsOpen(false)
      setOpen(true)
    }
  }
  const shown = label(selected, mode)

  useEffect(() => {
    if (!open) return undefined
    const previousFocus = document.activeElement
    const triggerElement = triggerRef.current
    closeButtonRef.current?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        return
      }
      if (event.key !== 'Tab') return
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll(
          'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ) || [],
      )
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus && typeof previousFocus.focus === 'function')
        previousFocus.focus()
      else triggerElement?.focus()
    }
  }, [open])

  return (
    <>
      <div className="relative">
        <input
          ref={triggerRef}
          id={id}
          name={name}
          type="text"
          value={shown}
          readOnly
          required={required}
          disabled={disabled}
          autoComplete="off"
          inputMode="none"
          placeholder={
            placeholder ||
            (mode === 'month' ? 'Seleccionar mes' : 'Seleccionar fecha')
          }
          onChange={() => {}}
          onClick={show}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              show()
            }
          }}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={`${dialogTitleId}-dialog`}
          className={
            'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 pr-10 text-left text-sm text-white placeholder:text-slate-400 hover:border-emerald-500/70 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-50 ' +
            className
          }
        />
        <CalendarDays className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" />
      </div>
      {open && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false)
          }}
        >
          <section
            ref={dialogRef}
            id={`${dialogTitleId}-dialog`}
            role="dialog"
            aria-modal="true"
            data-finance-date-picker-dialog="true"
            aria-labelledby={dialogTitleId}
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl"
          >
            <header className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
                  {mode === 'month' ? 'Seleccionar mes' : 'Seleccionar fecha'}
                </p>
                <h3
                  id={dialogTitleId}
                  className="mt-1 text-lg font-semibold capitalize text-white"
                >
                  {label(view, 'month')}
                </h3>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() =>
                  setView(
                    new Date(
                      view.getFullYear(),
                      view.getMonth() - (mode === 'month' ? 12 : 1),
                      1,
                    ),
                  )
                }
                aria-label="Anterior"
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setYearsOpen((v) => !v)}
                className="rounded-lg px-3 py-2 text-sm font-semibold text-emerald-300 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                {view.getFullYear()}
              </button>
              <button
                type="button"
                onClick={() =>
                  setView(
                    new Date(
                      view.getFullYear(),
                      view.getMonth() + (mode === 'month' ? 12 : 1),
                      1,
                    ),
                  )
                }
                aria-label="Siguiente"
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            {yearsOpen ? (
              <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto">
                {years.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      setView(new Date(y, view.getMonth(), 1))
                      setYearsOpen(false)
                    }}
                    className="rounded-lg bg-slate-800 px-2 py-3 text-sm text-slate-200 hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    {y}
                  </button>
                ))}
              </div>
            ) : mode === 'month' ? (
              <div className="grid grid-cols-3 gap-2">
                {monthNames.map((m, i) => {
                  const d = new Date(view.getFullYear(), i, 1)
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={blocked(d)}
                      onClick={() => emit(d)}
                      className={
                        'rounded-lg px-2 py-3 text-sm capitalize disabled:opacity-30 ' +
                        (i === view.getMonth()
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700') +
                        ' focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400'
                      }
                    >
                      {m.slice(0, 3)}
                    </button>
                  )
                })}
              </div>
            ) : (
              <>
                <div className="mb-2 grid grid-cols-7 text-center text-xs text-slate-400">
                  {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d, index) => (
                    <span
                      key={d}
                      aria-label={
                        [
                          'Lunes',
                          'Martes',
                          'Miércoles',
                          'Jueves',
                          'Viernes',
                          'Sábado',
                          'Domingo',
                        ][index]
                      }
                      className="py-2"
                    >
                      {d}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: offset }, (_, i) => (
                    <span key={'e' + i} />
                  ))}
                  {Array.from({ length: count }, (_, i) => {
                    const d = new Date(
                      view.getFullYear(),
                      view.getMonth(),
                      i + 1,
                    )
                    const active = selected && keyOf(selected) === keyOf(d)
                    return (
                      <button
                        key={i}
                        type="button"
                        disabled={blocked(d)}
                        onClick={() => emit(d)}
                        aria-label={d.toLocaleDateString('es-ES', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                        className={
                          'aspect-square rounded-lg text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-25 ' +
                          (active
                            ? 'bg-emerald-600 font-bold text-white'
                            : 'text-slate-200 hover:bg-slate-800')
                        }
                      >
                        {i + 1}
                      </button>
                    )
                  })}
                </div>
              </>
            )}
            <footer className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => {
                  onChange?.({ target: { value: '', name } })
                  setOpen(false)
                }}
                className="text-sm text-slate-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                Borrar
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                Cancelar
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  )
}
