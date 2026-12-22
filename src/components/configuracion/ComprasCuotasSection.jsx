import Collapsible from '@/components/ui/Collapsible'
import { useState } from 'react'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategoryBadge from '@/components/ui/CategoryBadge'
import { useCategoryVisuals } from '@/hooks/useCategoryVisuals'
import { fromCents, localDateInputValue, toCents } from '@/lib/finance-core'
import { summarizeInstallmentPlan } from '@/lib/installment-plan-draft'
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronRight,
  CreditCard,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react'

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

/** Primero las que tienen cuotas pendientes (la más próxima arriba), luego en pausa y al final las terminadas. */
function ordenarCompras(compras) {
  const rango = (compra) => {
    const pendiente = compra.historialCuotas?.some((cuota) => !cuota.pagada)
    if (!pendiente) return 2
    return compra.activo ? 0 : 1
  }
  const proxima = (compra) =>
    compra.historialCuotas?.find((cuota) => !cuota.pagada)?.fecha || '9999'
  return compras
    .slice()
    .sort((a, b) => rango(a) - rango(b) || proxima(a).localeCompare(proxima(b)))
}

const formatearDiaCuota = (fecha) =>
  fecha
    ? new Date(`${fecha}T12:00:00`)
        .toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
        .replace('.', '')
    : 'sin fecha'

const mesCorto = (fecha) =>
  new Date(`${String(fecha).slice(0, 10)}T12:00:00`)
    .toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })
    .replace('.', '')

const ICON_BUTTON =
  'flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-100'

export default function ComprasCuotasSection({
  comprasCuotas,
  onNew,
  totalCuotasPagadas,
  totalCuotasTotales,
  totalCuotasPendientes,
  mesProximoTexto,
  totalCuotasProximoMes,
  porcentajeCuotasPagadas,
  formatearMesCuota,
  editingCalendarioId,
  historialEditable,
  actualizarCuotaEditable,
  guardarCalendarioCuotas,
  cancelarEdicionCalendario,
  abrirEdicionCalendario,
  abrirDialogoPagoCuota,
  abrirEdicionCompraCuotas,
  toggleActivoCompraCuotas,
  eliminarCompraCuotas,
  children,
}) {
  const categoryVisualFor = useCategoryVisuals()
  const [abiertos, setAbiertos] = useState(() => new Set())
  const [mostrarTerminadas, setMostrarTerminadas] = useState(false)
  const hoy = localDateInputValue()
  const ordenadas = ordenarCompras(comprasCuotas)
  const estaTerminada = (compra) =>
    summarizeInstallmentPlan(compra, hoy).terminada
  const pendientes = ordenadas.filter((compra) => !estaTerminada(compra))
  const terminadas = ordenadas.filter(estaTerminada)
  const totalTerminadas = fromCents(
    terminadas.reduce(
      (total, compra) =>
        total + toCents(summarizeInstallmentPlan(compra, hoy).pagado || 0),
      0,
    ),
  )
  const alternarCalendario = (id) =>
    setAbiertos((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const renderTerminada = (compra) => {
    const resumen = summarizeInstallmentPlan(compra, hoy)
    return (
      <li
        key={compra.id}
        className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-slate-900 py-2 pl-3 pr-1"
      >
        <Check
          className="h-4 w-4 shrink-0 text-emerald-400"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-100">
            {compra.concepto}
          </p>
          <p className="text-xs text-slate-400">
            {resumen.total} {resumen.total === 1 ? 'cuota' : 'cuotas'}
            {resumen.fechaFin
              ? ` · terminó en ${formatearMesCuota(resumen.fechaFin)}`
              : ''}
          </p>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-emerald-300">
          {formatEuro(resumen.pagado)}
        </span>
        <button
          onClick={() => eliminarCompraCuotas(compra.id, compra.concepto)}
          className={ICON_BUTTON + ' hover:bg-rose-500/10 hover:text-rose-300'}
          title="Eliminar"
          aria-label={'Eliminar ' + compra.concepto}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </li>
    )
  }

  const renderCompra = (compra) => {
    const resumen = summarizeInstallmentPlan(compra, hoy)
    const proximaCuota = resumen.proxima
    const editandoCalendario = editingCalendarioId === compra.id
    const calendarioAbierto = editandoCalendario || abiertos.has(compra.id)
    const detalle = [
      compra.categoria,
      resumen.fechaFin ? 'hasta ' + mesCorto(resumen.fechaFin) : '',
    ]
      .filter(Boolean)
      .join(' · ')

    return (
      <li
        key={compra.id}
        className={
          'rounded-2xl border bg-slate-900 p-4 ' +
          (resumen.vencidas > 0
            ? 'border-rose-400/25'
            : 'border-white/[0.06]') +
          (compra.activo ? '' : ' opacity-75')
        }
      >
        <div className="flex items-start gap-3">
          <CategoryBadge
            visual={categoryVisualFor(compra.categoria, 'expense')}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="truncate text-sm font-semibold text-slate-100">
                {compra.concepto}
              </h3>
              {!compra.activo && (
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-300">
                  En pausa
                </span>
              )}
            </div>
            <p className="truncate text-xs text-slate-400 first-letter:uppercase">
              {detalle}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-sm font-semibold tabular-nums text-slate-100">
              {formatEuro(resumen.restante)}
            </p>
            <p className="text-[11px] text-slate-400">por pagar</p>
          </div>
        </div>

        {resumen.vencidas > 0 && (
          <p className="mt-3 flex items-center gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200">
            <AlertTriangle
              className="h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            {resumen.vencidas === 1
              ? '1 cuota vencida'
              : `${resumen.vencidas} cuotas vencidas`}{' '}
            · {formatEuro(resumen.importeVencido)}
          </p>
        )}
        {compra.notas && (
          <p className="mt-2 text-xs leading-5 text-slate-400">
            {compra.notas}
          </p>
        )}

        <div className="mt-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {resumen.pagadas} de {resumen.total} cuotas pagadas
            </span>
            <span className="tabular-nums text-slate-400">
              {formatEuro(resumen.pagado)} de {formatEuro(compra.montoTotal)}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={'Cuotas pagadas de ' + compra.concepto}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(resumen.porcentaje)}
            className="h-2 overflow-hidden rounded-full bg-white/[0.06]"
          >
            <div
              className="h-full origin-left rounded-full bg-emerald-400 transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ transform: `scaleX(${resumen.porcentaje / 100})` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-xs">
            <span className="min-w-0 truncate text-slate-400">
              {proximaCuota ? (
                <>
                  Próxima:{' '}
                  <span className="font-medium text-slate-200">
                    {formatEuro(proximaCuota.monto)}
                  </span>{' '}
                  el {formatearDiaCuota(proximaCuota.fecha)}
                </>
              ) : (
                'Sin cuotas pendientes'
              )}
            </span>
            <button
              type="button"
              onClick={() => alternarCalendario(compra.id)}
              aria-expanded={calendarioAbierto}
              disabled={editandoCalendario}
              className="inline-flex min-h-9 shrink-0 items-center gap-1 font-medium text-emerald-300 hover:text-emerald-200 disabled:opacity-60"
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {calendarioAbierto ? 'Ocultar' : 'Calendario'}
            </button>
          </div>
          {resumen.costeFinanciacion !== null && (
            <p
              className={`mt-2 text-xs ${
                resumen.costeFinanciacion > 0
                  ? 'text-amber-300/90'
                  : 'text-emerald-300/90'
              }`}
            >
              {resumen.costeFinanciacion > 0
                ? `Coste de financiación: ${formatEuro(resumen.costeFinanciacion)} (${String(resumen.porcentajeFinanciacion).replace('.', ',')} % sobre el precio al contado de ${formatEuro(compra.precioContado)}).`
                : resumen.costeFinanciacion < 0
                  ? `Pagas ${formatEuro(-resumen.costeFinanciacion)} menos que al contado.`
                  : 'Sin intereses: pagas lo mismo que al contado.'}
            </p>
          )}
        </div>

        <Collapsible
          open={calendarioAbierto}
          className="mt-3 rounded-xl border border-white/[0.06] bg-slate-950/40 p-3 text-sm"
        >
          <div className="space-y-2">
            {(compra.historialCuotas || []).map((cuota) => (
              <div
                key={cuota.numero}
                className="grid grid-cols-1 items-center gap-2 border-b border-white/[0.06] py-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_auto]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-200">
                      Cuota {cuota.numero} de {compra.cuotasTotales}
                    </span>
                    <span className="capitalize text-slate-400">
                      {formatearMesCuota(
                        editingCalendarioId === compra.id
                          ? historialEditable.find(
                              (item) => item.numero === cuota.numero,
                            )?.fecha || cuota.fecha
                          : cuota.fecha,
                      )}
                    </span>
                    <span
                      className={
                        cuota.pagada
                          ? 'text-emerald-300'
                          : cuota.fecha && cuota.fecha < hoy
                            ? 'font-semibold text-orange-300'
                            : 'text-amber-300'
                      }
                    >
                      {cuota.pagada
                        ? 'Pagada'
                        : cuota.fecha && cuota.fecha < hoy
                          ? 'Vencida'
                          : 'Pendiente'}
                    </span>
                  </div>
                  {editingCalendarioId === compra.id && (
                    <label className="mt-2 block text-xs text-slate-400">
                      Fecha de vencimiento
                      <FinanceDatePicker
                        value={
                          historialEditable.find(
                            (item) => item.numero === cuota.numero,
                          )?.fecha ||
                          cuota.fecha ||
                          ''
                        }
                        disabled={Boolean(cuota.pagada || cuota.transactionId)}
                        onChange={(e) =>
                          actualizarCuotaEditable(
                            cuota.numero,
                            'fecha',
                            e.target.value,
                          )
                        }
                        className="mt-1 w-full rounded-md border border-white/10 bg-slate-900 px-2 py-1.5 text-xs text-white disabled:opacity-50"
                        type="date"
                      />
                    </label>
                  )}
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  {editingCalendarioId === compra.id ? (
                    <label className="text-xs text-slate-400">
                      Importe (€)
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={
                          historialEditable.find(
                            (item) => item.numero === cuota.numero,
                          )?.monto ?? cuota.monto
                        }
                        disabled={Boolean(cuota.pagada || cuota.transactionId)}
                        onChange={(e) =>
                          actualizarCuotaEditable(
                            cuota.numero,
                            'monto',
                            e.target.value,
                          )
                        }
                        className="mt-1 w-28 rounded-md border border-white/10 bg-slate-900 px-2 py-1.5 text-right text-xs font-semibold text-white disabled:opacity-50"
                      />
                    </label>
                  ) : (
                    <span className="font-semibold text-white">
                      {formatEuro(Number(cuota.monto || 0))}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {editingCalendarioId === compra.id ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span className="text-xs text-slate-400">
                Los importes deben sumar {formatEuro(Number(compra.montoTotal))}
                . Los pagos vinculados están bloqueados.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={cancelarEdicionCalendario}
                  className="min-h-9 rounded-lg bg-slate-800 px-3 text-xs text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => guardarCalendarioCuotas(compra)}
                  className="min-h-9 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Guardar calendario
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => abrirEdicionCalendario(compra)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs text-slate-200 hover:bg-slate-700"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar importes y fechas
              </button>
            </div>
          )}
        </Collapsible>

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
          {proximaCuota && (
            <button
              type="button"
              onClick={() => abrirDialogoPagoCuota(compra, proximaCuota)}
              className="min-h-10 shrink-0 rounded-xl bg-emerald-400/10 px-3 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-400/20 active:scale-[0.97]"
            >
              Pagar cuota {proximaCuota.numero}
            </button>
          )}
          {!proximaCuota && <span aria-hidden="true" />}
          <div className="flex shrink-0 items-center">
            <button
              onClick={() => abrirEdicionCompraCuotas(compra)}
              className={ICON_BUTTON}
              aria-label="Editar plan"
              title="Editar plan"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              onClick={() => toggleActivoCompraCuotas(compra.id, compra.activo)}
              className={ICON_BUTTON}
              title={compra.activo ? 'Pausar' : 'Reactivar'}
              aria-label={
                compra.activo
                  ? 'Pausar ' + compra.concepto
                  : 'Reactivar ' + compra.concepto
              }
            >
              {compra.activo ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              onClick={() => eliminarCompraCuotas(compra.id, compra.concepto)}
              className={
                ICON_BUTTON + ' hover:bg-rose-500/10 hover:text-rose-300'
              }
              title="Eliminar"
              aria-label={'Eliminar ' + compra.concepto}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </li>
    )
  }

  return (
    <section id="compras-cuotas" className="scroll-mt-24 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs leading-5 text-slate-400">
          Compras que pagas a plazos: móvil, muebles, préstamos…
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

      {comprasCuotas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center">
          <CreditCard
            className="mx-auto mb-3 h-8 w-8 text-slate-400"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-slate-200">
            Aún no tienes compras a cuotas
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-400">
            Apunta lo que pagas a plazos y verás cuánto te queda y cuándo vence
            cada cuota.
          </p>
          <button
            type="button"
            onClick={onNew}
            className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Añadir compra a cuotas
          </button>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4">
            <p className="text-xs font-medium text-slate-400">
              Te queda por pagar
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-white">
              {formatEuro(totalCuotasPendientes)}
            </p>
            <div
              role="progressbar"
              aria-label="Cuotas pagadas en total"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(porcentajeCuotasPagadas)}
              className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.06]"
            >
              <div
                className="h-full origin-left rounded-full bg-emerald-400 transition-transform duration-500 ease-out motion-reduce:transition-none"
                style={{
                  transform: `scaleX(${porcentajeCuotasPagadas / 100})`,
                }}
              />
            </div>
            <p className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-slate-400">
              <span>
                {totalCuotasPagadas} de {totalCuotasTotales} cuotas pagadas
              </span>
              <span className="first-letter:uppercase">
                {mesProximoTexto}: {formatEuro(totalCuotasProximoMes)}
              </span>
            </p>
          </div>

          <ul className="space-y-2" aria-label="Compras a cuotas">
            {pendientes.map(renderCompra)}
          </ul>

          {terminadas.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setMostrarTerminadas((open) => !open)}
                aria-expanded={mostrarTerminadas}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-1 text-left text-sm font-medium text-slate-300 hover:text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <ChevronRight
                    className={
                      'finance-chevron h-4 w-4' +
                      (mostrarTerminadas ? ' rotate-90' : '')
                    }
                    aria-hidden="true"
                  />
                  Terminadas ({terminadas.length})
                </span>
                <span className="text-xs font-normal text-slate-400">
                  {formatEuro(totalTerminadas)} pagados
                </span>
              </button>
              <Collapsible open={mostrarTerminadas} className="mt-2">
                <ul className="space-y-2">{terminadas.map(renderTerminada)}</ul>
              </Collapsible>
            </div>
          )}
        </>
      )}
    </section>
  )
}
