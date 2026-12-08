import { CalendarClock, CreditCard, PieChart } from 'lucide-react'

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

function ResumenFila({ icon: Icon, tone, label, detail, value, valueClass }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-100">
          {label}
        </span>
        <span className="block truncate text-xs text-slate-400 first-letter:uppercase">
          {detail}
        </span>
      </span>
      <span
        className={`shrink-0 text-base font-semibold tabular-nums ${valueClass}`}
      >
        {value}
      </span>
    </div>
  )
}

/** Cabecera de Gestión financiera: lo que cuesta cada mes y lo previsto para el siguiente. */
export default function GestionResumen({
  pagosActivos,
  totalPagosMensuales,
  totalCuotasPendientes,
  totalCuotasProximoMes,
  totalPresupuestoMesProximo,
  mesProximoTexto,
}) {
  return (
    <header className="space-y-4">
      <h1 className="sr-only">Gestión financiera</h1>
      <p className="max-w-3xl text-[13px] leading-6 text-slate-400">
        Organiza pagos recurrentes, compras a cuotas y presupuestos desde un
        solo lugar. La planificación no modifica el saldo de tus cuentas.
      </p>

      <div>
        <p className="text-xs font-medium text-slate-400">
          Compromisos fijos al mes
        </p>
        <p className="mt-1 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-amber-300">
          {formatEuro(totalPagosMensuales)}
        </p>
        <p className="mt-2 text-[13px] text-slate-400">
          {pagosActivos}{' '}
          {pagosActivos === 1 ? 'pago fijo activo' : 'pagos fijos activos'} ·
          equivalente mensual
        </p>
      </div>

      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900">
        <ResumenFila
          icon={CreditCard}
          tone="bg-rose-500/15 text-rose-300"
          label="Cuotas pendientes"
          detail="Saldo que queda por pagar"
          value={formatEuro(totalCuotasPendientes)}
          valueClass="text-rose-300"
        />
        <ResumenFila
          icon={CalendarClock}
          tone="bg-violet-500/15 text-violet-300"
          label="Cuotas del próximo mes"
          detail={mesProximoTexto}
          value={formatEuro(totalCuotasProximoMes)}
          valueClass="text-violet-300"
        />
        <ResumenFila
          icon={PieChart}
          tone="bg-sky-500/15 text-sky-300"
          label="Presupuesto previsto"
          detail={mesProximoTexto}
          value={formatEuro(totalPresupuestoMesProximo)}
          valueClass="text-sky-300"
        />
      </div>
    </header>
  )
}
