import { useEffect, useRef, useState } from 'react'
import { Download, FileSpreadsheet, FileText } from 'lucide-react'

/**
 * Botón de descarga con las opciones de exportación de un listado:
 * informe de Excel del tipo visible, informe de gastos e ingresos o CSV.
 *
 * @param {{
 *   kind: 'expense' | 'income',
 *   disabled?: boolean,
 *   exporting?: boolean,
 *   onExport: (format: 'xlsx' | 'both' | 'csv') => void,
 * }} props
 */
export default function ExportMenu({ kind, disabled, exporting, onExport }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const isExpense = kind === 'expense'

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const options = [
    {
      format: 'xlsx',
      icon: FileSpreadsheet,
      label: isExpense ? 'Informe de gastos' : 'Informe de ingresos',
      hint: 'Excel con resumen, gráficos y detalle',
    },
    {
      format: 'both',
      icon: FileSpreadsheet,
      label: 'Informe de gastos e ingresos',
      hint: 'Incluye balance y tasa de ahorro',
    },
    {
      format: 'csv',
      icon: FileText,
      label: 'Datos en CSV',
      hint: 'Solo la tabla, sin formato',
    },
  ]
  const title = isExpense ? 'Descargar gastos' : 'Descargar ingresos'

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled || exporting}
        aria-busy={exporting}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={title}
        title={title}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100 disabled:opacity-30"
      >
        <Download className="h-4 w-4" />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={title}
          className="absolute right-0 z-20 mt-1 w-64 overflow-hidden rounded-xl border border-white/10 bg-slate-900 py-1 shadow-xl"
        >
          {options.map(({ format, icon: Icon, label, hint }) => (
            <button
              key={format}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onExport(format)
              }}
              className="flex w-full items-start gap-3 px-3.5 py-2.5 text-left hover:bg-slate-800"
            >
              <Icon
                className={
                  'mt-0.5 h-4 w-4 shrink-0 ' +
                  (format === 'csv' ? 'text-slate-400' : 'text-emerald-400')
                }
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block text-sm text-slate-100">{label}</span>
                <span className="block text-xs text-slate-400">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
