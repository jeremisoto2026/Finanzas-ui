import { AlertCircle, CheckCircle, RefreshCw, X } from 'lucide-react'

/** Pantalla mientras se cargan pagos fijos, cuotas y presupuestos. */
export function GestionCargando() {
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-center">
        <RefreshCw className="h-12 w-12 text-blue-400 animate-spin mx-auto mb-4" />
        <p className="text-slate-400 text-lg">
          Cargando configuración financiera...
        </p>
        <p className="text-slate-400 text-sm mt-2">
          Conectando con tu base de datos
        </p>
      </div>
    </div>
  )
}

/** Pantalla de error de carga; nunca muestra datos de demostración. */
export function GestionErrorCarga({ message }) {
  return (
    <div className="min-h-screen bg-slate-950 p-6">
      <div className="max-w-2xl mx-auto mt-20">
        <div className="bg-red-900/20 border border-red-800/30 rounded-xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <h2 className="text-xl font-bold text-white">
              Error al cargar configuración
            </h2>
          </div>
          <p className="text-slate-300 mb-4">{message}</p>
          <p className="text-slate-400 text-sm mb-6">
            No se muestran datos de demostración. Comprueba la conexión y vuelve
            a intentarlo.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition"
          >
            Reintentar
          </button>
        </div>
      </div>
    </div>
  )
}

/** Aviso de éxito o error tras guardar o pagar. */
export function GestionMensaje({ mensaje, onClose }) {
  if (!mensaje) return null
  const isError = mensaje.type === 'error'
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`mb-5 flex items-start gap-3 rounded-xl border p-4 text-sm ${isError ? 'border-rose-700/60 bg-rose-950/30 text-rose-200' : 'border-emerald-700/50 bg-emerald-950/20 text-emerald-200'}`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
      ) : (
        <CheckCircle className="mt-0.5 h-5 w-5 shrink-0" />
      )}
      <p>{mensaje.message}</p>
      <button
        type="button"
        onClick={onClose}
        className="ml-auto text-current/70 hover:text-current"
        aria-label="Cerrar aviso"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

/** Cuotas marcadas como pagadas que no tienen un movimiento bancario vinculado. */
export function CuotasSinMovimiento({ count }) {
  if (count <= 0) return null
  return (
    <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-sm">
      <p className="font-semibold text-amber-100">
        {count === 1
          ? '1 cuota pagada sin gasto vinculado'
          : count + ' cuotas pagadas sin gasto vinculado'}
      </p>
      <p className="mt-0.5 text-xs leading-5 text-amber-200/80">
        Para no duplicar nada, no se crean solas. Desde el calendario de cada
        compra puedes vincular el gasto o registrarlo.
      </p>
    </div>
  )
}
