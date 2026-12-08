import { useMemo } from 'react'
import { Repeat } from 'lucide-react'
import { detectRecurringCharges } from '@/lib/recurring-detection'
import { useDismissedIds } from '@/hooks/useDismissedIds'

const MAX_ROWS = 4

const euro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const FREQUENCY_LABELS = {
  semanal: 'cada semana',
  quincenal: 'cada dos semanas',
  mensual: 'cada mes',
  trimestral: 'cada tres meses',
  anual: 'cada año',
}

function todayInMadrid() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
}

/**
 * Cargos que se repiten y no están dados de alta. «Añadir» abre el formulario
 * de pago fijo ya relleno: no se guarda nada hasta que el usuario lo confirma.
 */
export default function SuscripcionesDetectadas({
  gastos,
  pagosFijos,
  comprasCuotas,
  onCreate,
}) {
  const [dismissed, dismiss] = useDismissedIds(
    'finanzas:suscripciones-descartadas',
  )
  const candidates = useMemo(() => {
    const existing = [
      ...(pagosFijos || []).map((pago) => ({
        nombre: pago.nombre,
        monto: pago.monto,
        frecuencia: pago.frecuencia,
      })),
      ...(comprasCuotas || []).map((compra) => ({
        nombre: compra.concepto,
        monto: compra.historialCuotas?.[0]?.monto,
        frecuencia: compra.frecuenciaPago,
      })),
    ]
    return detectRecurringCharges(gastos, {
      existing,
      today: todayInMadrid(),
      dismissed,
    }).slice(0, MAX_ROWS)
  }, [gastos, pagosFijos, comprasCuotas, dismissed])

  if (!candidates.length) return null

  return (
    <section
      aria-labelledby="suscripciones-detectadas"
      className="rounded-2xl border border-white/[0.06] bg-slate-900"
    >
      <div className="flex items-start gap-3 px-4 pb-2 pt-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
          <Repeat className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2
            id="suscripciones-detectadas"
            className="text-[15px] font-semibold text-slate-100"
          >
            Posibles pagos fijos
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-slate-400">
            Se repiten en tus gastos y aún no están en tus pagos fijos. Añádelos
            para que cuenten en la previsión del mes.
          </p>
        </div>
      </div>
      {candidates.map((candidate) => (
        <div
          key={candidate.key}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/[0.06] px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-100">
              {candidate.nombre}
            </p>
            <p className="text-xs text-slate-400">
              {euro(candidate.monto)} {FREQUENCY_LABELS[candidate.frecuencia]} ·
              visto {candidate.ocurrencias} veces
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => dismiss(candidate.key)}
              className="min-h-9 rounded-lg px-3 text-xs font-medium text-slate-400 hover:text-slate-200"
            >
              No es fijo
            </button>
            <button
              type="button"
              onClick={() => onCreate(candidate)}
              className="min-h-9 rounded-lg bg-emerald-400 px-3 text-xs font-semibold text-emerald-950 hover:bg-emerald-300"
            >
              Añadir
            </button>
          </div>
        </div>
      ))}
    </section>
  )
}
