export const GESTION_TABS = [
  { id: 'pagos', label: 'Pagos fijos' },
  { id: 'presupuestos', label: 'Presupuestos' },
  { id: 'cuotas', label: 'Cuotas' },
]

/**
 * Tres tarjetas que resumen cada bloque y a la vez sirven de pestañas: se ve
 * la cifra clave de cada uno y se toca para abrirlo.
 */
export default function GestionTabs({ active, onChange, stats }) {
  const onKeyDown = (event) => {
    const index = GESTION_TABS.findIndex((tab) => tab.id === active)
    const step =
      event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next =
      GESTION_TABS[(index + step + GESTION_TABS.length) % GESTION_TABS.length]
    onChange(next.id)
    document.getElementById('gestion-tab-' + next.id)?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label="Secciones de pagos y presupuestos"
      onKeyDown={onKeyDown}
      className="grid grid-cols-3 gap-2"
    >
      {GESTION_TABS.map(({ id, label }) => {
        const selected = active === id
        const stat = stats[id] || {}
        return (
          <button
            key={id}
            id={'gestion-tab-' + id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={'gestion-panel-' + id}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            className={
              'min-w-0 rounded-2xl border p-3 text-left transition-[background-color,border-color,transform] duration-200 active:scale-[0.98] ' +
              (selected
                ? 'border-emerald-400/40 bg-emerald-400/[0.07]'
                : 'border-white/[0.06] bg-slate-900 hover:border-white/10 hover:bg-white/[0.03]')
            }
          >
            <span
              className={
                'block truncate text-xs font-medium ' +
                (selected ? 'text-emerald-200' : 'text-slate-400')
              }
            >
              {label}
            </span>
            <span
              className={
                'mt-1.5 block truncate text-[15px] font-semibold tabular-nums ' +
                (stat.tone || 'text-slate-100')
              }
            >
              {stat.value}
            </span>
            <span className="mt-0.5 block truncate text-[11px] text-slate-400">
              {stat.detail}
            </span>
          </button>
        )
      })}
    </div>
  )
}
