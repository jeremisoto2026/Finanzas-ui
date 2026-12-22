import { Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react'
import CategoryBadge from '@/components/ui/CategoryBadge'
import { useCategoryVisuals } from '@/hooks/useCategoryVisuals'
import FixedPaymentHistory from '@/components/configuracion/FixedPaymentHistory'
import { localDateInputValue } from '@/lib/finance-core'
import { daysBetween, describeDueDate } from '@/lib/upcoming-payments'

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const FRECUENCIAS = {
  semanal: 'Semanal',
  quincenal: 'Quincenal',
  mensual: 'Mensual',
  bimestral: 'Bimestral',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
}

const diaCorto = (fecha) =>
  new Date(fecha + 'T12:00:00')
    .toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
    .replace('.', '')

/** Estado del periodo actual de un pago fijo, en texto y color. */
function estadoPago(pago, hoy) {
  if (!pago.activo) return { text: 'En pausa', tone: 'text-slate-400' }
  if (pago.pagadoPeriodo)
    return { text: 'Pagado este periodo', tone: 'text-emerald-300' }
  if (!pago.fechaInicio) return { text: 'Sin fecha', tone: 'text-slate-400' }
  if (pago.periodoBloqueado)
    return {
      text: 'Próximo: ' + diaCorto(pago.fechaInicio),
      tone: 'text-slate-400',
    }
  const dias = daysBetween(hoy, pago.fechaInicio)
  if (dias < 0)
    return {
      text: 'Vencido · ' + describeDueDate(dias).toLowerCase(),
      tone: 'text-rose-300',
    }
  return {
    text:
      'Vence el ' +
      diaCorto(pago.fechaInicio) +
      (dias <= 7 ? ' · ' + describeDueDate(dias).toLowerCase() : ''),
    tone: dias <= 3 ? 'text-amber-300' : 'text-slate-400',
  }
}

const ICON_BUTTON =
  'flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-100'

export default function PagosFijosSection({
  pagosFijos,
  onNew,
  onPay,
  onToggleActive,
  onEdit,
  onDelete,
  onForgetMerchants,
  children,
}) {
  const categoryVisualFor = useCategoryVisuals()
  const hoy = localDateInputValue()
  // Activos primero, por fecha de vencimiento; los pausados al final.
  const ordenados = pagosFijos
    .slice()
    .sort(
      (a, b) =>
        Number(b.activo) - Number(a.activo) ||
        String(a.fechaInicio || '9999').localeCompare(
          String(b.fechaInicio || '9999'),
        ),
    )

  return (
    <section id="pagos-fijos" className="scroll-mt-24 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs leading-5 text-slate-400">
          Gastos que se repiten: alquiler, recibos, suscripciones…
        </p>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-sm font-semibold text-slate-100 transition hover:bg-white/[0.06]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Añadir
        </button>
      </div>

      {children}

      {pagosFijos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center">
          <Repeat
            className="mx-auto mb-3 h-8 w-8 text-slate-400"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-200">
            Aún no tienes pagos fijos
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-400">
            Añade el alquiler, la luz o tus suscripciones y te avisaremos antes
            de que venzan.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Añadir pago fijo
          </button>
        </div>
      ) : (
        <ul className="space-y-2" aria-label="Pagos fijos">
          {ordenados.map((pago) => {
            const estado = estadoPago(pago, hoy)
            const puedePagar =
              pago.activo && !pago.pagadoPeriodo && !pago.periodoBloqueado
            const detalle = [
              FRECUENCIAS[pago.frecuencia] || pago.frecuencia,
              pago.categoria,
              pago.metodo,
            ]
              .filter(Boolean)
              .join(' · ')
            return (
              <li
                key={pago.id}
                className={
                  'rounded-2xl border border-white/[0.06] bg-slate-900 p-4 ' +
                  (pago.activo ? '' : 'opacity-70')
                }
              >
                <div className="flex items-start gap-3">
                  <CategoryBadge
                    visual={categoryVisualFor(pago.categoria, 'expense')}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-100">
                      {pago.nombre}
                    </p>
                    <p className="truncate text-xs text-slate-400">{detalle}</p>
                    <p
                      className={
                        'mt-1 truncate text-xs font-medium ' + estado.tone
                      }
                    >
                      {estado.text}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-slate-100">
                      {pago.montoVariable ? '≈ ' : ''}
                      {formatEuro(pago.monto)}
                    </p>
                    {pago.montoVariable && (
                      <p className="text-[11px] text-slate-400">aproximado</p>
                    )}
                  </div>
                </div>

                {pago.notas && (
                  <p className="mt-2 text-xs leading-5 text-slate-400">
                    {pago.notas}
                  </p>
                )}
                <div className="mt-1 pl-[50px]">
                  <FixedPaymentHistory
                    pago={pago}
                    onForgetMerchants={onForgetMerchants}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  {puedePagar && (
                    <button
                      type="button"
                      onClick={() => onPay(pago)}
                      className="min-h-10 shrink-0 rounded-xl bg-emerald-400/10 px-3.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-400/20 active:scale-[0.97]"
                    >
                      Marcar pagado
                    </button>
                  )}
                  {!puedePagar && <span aria-hidden="true" />}
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      onClick={() => onToggleActive(pago.id, pago.activo)}
                      className={ICON_BUTTON}
                      title={pago.activo ? 'Pausar' : 'Reactivar'}
                      aria-label={
                        pago.activo
                          ? 'Pausar ' + pago.nombre
                          : 'Reactivar ' + pago.nombre
                      }
                    >
                      {pago.activo ? (
                        <Pause className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(pago)}
                      className={ICON_BUTTON}
                      title="Editar"
                      aria-label={'Editar ' + pago.nombre}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(pago.id, pago.nombre)}
                      className={
                        ICON_BUTTON +
                        ' hover:bg-rose-500/10 hover:text-rose-300'
                      }
                      title="Eliminar"
                      aria-label={'Eliminar ' + pago.nombre}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
