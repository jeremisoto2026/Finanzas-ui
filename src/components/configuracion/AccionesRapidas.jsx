import { Plus } from 'lucide-react'

const SECTION_LINK =
  'rounded-full border border-white/10 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-200'

/** Botones para crear pagos fijos o compras a cuotas y enlaces a cada bloque. */
export default function AccionesRapidas({
  onNuevoPagoFijo,
  onNuevaCompraCuotas,
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Acciones rápidas</h2>
          <p className="text-xs text-slate-400">
            Crea o actualiza tus elementos de planificación.
          </p>
        </div>
        <nav
          aria-label="Secciones de gestión financiera"
          className="flex flex-wrap gap-2"
        >
          <a href="#pagos-fijos" className={SECTION_LINK}>
            Pagos fijos
          </a>
          <a href="#presupuestos-mensuales" className={SECTION_LINK}>
            Presupuestos
          </a>
          <a href="#compras-cuotas" className={SECTION_LINK}>
            Compras a cuotas
          </a>
        </nav>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onNuevoPagoFijo}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/[0.07] px-4 py-3 text-left transition hover:border-amber-400/40 hover:bg-amber-500/10"
        >
          <span>
            <span className="block text-sm font-semibold text-amber-100">
              Nuevo pago fijo
            </span>
            <span className="mt-0.5 block text-xs text-slate-400">
              Añade un gasto recurrente
            </span>
          </span>
          <Plus className="h-5 w-5 shrink-0 text-amber-300 transition-transform group-hover:scale-110" />
        </button>
        <button
          type="button"
          onClick={onNuevaCompraCuotas}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-purple-500/20 bg-purple-500/[0.07] px-4 py-3 text-left transition hover:border-purple-400/40 hover:bg-purple-500/10"
        >
          <span>
            <span className="block text-sm font-semibold text-purple-100">
              Nueva compra a cuotas
            </span>
            <span className="mt-0.5 block text-xs text-slate-400">
              Organiza importes y vencimientos
            </span>
          </span>
          <Plus className="h-5 w-5 shrink-0 text-purple-300 transition-transform group-hover:scale-110" />
        </button>
      </div>
    </section>
  )
}
