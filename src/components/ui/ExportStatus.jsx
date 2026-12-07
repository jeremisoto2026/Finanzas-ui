import { AlertCircle, CheckCircle2, X } from 'lucide-react'

/** Resultado de una exportación: dónde se guardó el archivo o por qué falló. */
export default function ExportStatus({ status, onDismiss }) {
  if (!status) return null
  const isError = status.type === 'error'
  const Icon = isError ? AlertCircle : CheckCircle2
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-5 ${isError ? 'border-rose-700/60 bg-rose-950/30 text-rose-200' : 'border-emerald-700/50 bg-emerald-950/25 text-emerald-200'}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{status.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar aviso"
        className="shrink-0 rounded-md p-0.5 opacity-70 hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}
