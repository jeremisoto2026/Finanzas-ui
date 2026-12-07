const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

/** Cabecera de Gestión financiera con los indicadores del próximo periodo. */
export default function GestionResumen({
  pagosActivos,
  totalPagosMensuales,
  totalCuotasPendientes,
  totalCuotasProximoMes,
  totalPresupuestoMesProximo,
  mesProximoTexto,
}) {
  return (
    <header className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="min-w-0">
            <h1 className="sr-only">Gestión financiera</h1>
            <p className="max-w-3xl text-[13px] leading-6 text-slate-400">
              Organiza pagos recurrentes, compras a cuotas y presupuestos desde
              un solo lugar. La planificación no modifica el saldo de tus
              cuentas.
            </p>
          </div>
        </div>
        <div className="shrink-0 rounded-xl border border-white/[0.06] bg-slate-900 px-4 py-3 sm:text-right">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
            Próximo periodo
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-200 first-letter:uppercase">
            {mesProximoTexto}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <article className="min-w-0 rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Pagos fijos activos</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-white">
            {pagosActivos}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Servicios y compromisos
          </p>
        </article>
        <article className="min-w-0 rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Coste fijo mensual</p>
          <p className="mt-2 truncate text-xl font-bold tabular-nums text-amber-300">
            {formatEuro(totalPagosMensuales)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Equivalente mensual</p>
        </article>
        <article className="min-w-0 rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Cuotas pendientes</p>
          <p className="mt-2 truncate text-xl font-bold tabular-nums text-rose-300">
            {formatEuro(totalCuotasPendientes)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Saldo por pagar</p>
        </article>
        <article className="min-w-0 rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
          <p className="text-xs text-slate-400">Cuotas del próximo mes</p>
          <p className="mt-2 truncate text-xl font-bold tabular-nums text-purple-300">
            {formatEuro(totalCuotasProximoMes)}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-400 first-letter:uppercase">
            {mesProximoTexto}
          </p>
        </article>
        <article className="col-span-2 min-w-0 rounded-2xl border border-white/[0.06] bg-slate-900 p-4 sm:col-span-1">
          <p className="text-xs text-slate-400">Presupuesto previsto</p>
          <p className="mt-2 truncate text-xl font-bold tabular-nums text-sky-300">
            {formatEuro(totalPresupuestoMesProximo)}
          </p>
          <p className="mt-1 truncate text-[11px] text-slate-400 first-letter:uppercase">
            {mesProximoTexto}
          </p>
        </article>
      </div>
    </header>
  )
}
