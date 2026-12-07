import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import { sumMoney } from '@/lib/finance-core'
import {
  Calculator,
  ChevronDown,
  ChevronRight,
  Receipt,
  Pencil,
  Check,
  Eye,
  EyeOff,
  Trash2,
} from 'lucide-react'

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

export default function ComprasCuotasSection({
  comprasCuotas,
  setAcordeonesAbiertos,
  acordeonesAbiertos,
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
  abrirEdicionCalendario,
  abrirDialogoPagoCuota,
  abrirEdicionCompraCuotas,
  toggleActivoCompraCuotas,
  eliminarCompraCuotas,
}) {
  return (
    <section
      id="compras-cuotas"
      className="mb-8 scroll-mt-24 overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 shadow-sm"
    >
      <div className="px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Calculator className="h-5 w-5 text-purple-400" />
          <span className="font-semibold text-white">Compras a Cuotas</span>
          <span className="text-xs text-slate-400 bg-slate-900 px-2 py-1 rounded">
            {comprasCuotas.length} en total •{' '}
            {comprasCuotas.filter((c) => c.activo).length} activas
          </span>
        </div>
        <button
          onClick={() =>
            setAcordeonesAbiertos({
              ...acordeonesAbiertos,
              comprasCuotas: !acordeonesAbiertos.comprasCuotas,
            })
          }
          className="p-2 hover:bg-slate-800 rounded-lg transition"
        >
          {acordeonesAbiertos.comprasCuotas ? (
            <ChevronDown className="h-5 w-5 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 text-slate-400" />
          )}
        </button>
      </div>

      {acordeonesAbiertos.comprasCuotas && (
        <div className="px-6 py-4 border-t border-white/[0.06]">
          {/* ESTADÍSTICAS DE CUOTAS */}
          <div className="mb-6 p-4 bg-slate-800/30 rounded-lg">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-xs text-slate-400 mb-1">
                  Planes registrados
                </div>
                <div className="text-xl font-bold text-purple-400">
                  {comprasCuotas.length}
                </div>
              </div>
              <div className="text-center">
                <div className="text-xs text-slate-400 mb-1">
                  Cuotas pagadas
                </div>
                <div className="text-xl font-bold text-emerald-400">
                  {totalCuotasPagadas} / {totalCuotasTotales}
                </div>
              </div>
              <div className="text-center">
                <div className="text-xs text-slate-400 mb-1">
                  Pendiente total
                </div>
                <div className="text-xl font-bold text-rose-400">
                  {formatEuro(totalCuotasPendientes)}
                </div>
              </div>
              <div className="text-center">
                <div className="text-xs text-slate-400 mb-1">
                  Pendiente en {mesProximoTexto}
                </div>
                <div className="text-xl font-bold text-amber-400">
                  {formatEuro(totalCuotasProximoMes)}
                </div>
              </div>
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-400">Progreso general</span>
                <span className="text-slate-300 font-medium">
                  {porcentajeCuotasPagadas.toFixed(1)}%
                </span>
              </div>
              <div className="w-full bg-slate-700 rounded-full h-2">
                <div
                  className="h-2 rounded-full bg-gradient-to-r from-purple-500 to-pink-500"
                  style={{ width: `${porcentajeCuotasPagadas}%` }}
                ></div>
              </div>
            </div>
          </div>

          {comprasCuotas.length === 0 ? (
            <div className="text-center py-8">
              <Receipt className="h-12 w-12 text-slate-400 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">
                No hay compras a cuotas configuradas
              </p>
              <p className="text-slate-400 text-xs mt-1">
                Usa el botón "Nueva compra a cuotas" para agregar una
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {comprasCuotas.map((compra) => {
                const porcentaje =
                  compra.cuotasTotales > 0
                    ? (compra.cuotasPagadas / compra.cuotasTotales) * 100
                    : 0
                const cuotasRestantes =
                  compra.cuotasTotales - compra.cuotasPagadas
                const proximaCuota = compra.historialCuotas?.find(
                  (cuota) => !cuota.pagada,
                )

                return (
                  <div
                    key={compra.id}
                    className="p-4 bg-slate-800/30 rounded-lg border border-white/10"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-3">
                          <div className="p-2 bg-purple-900/30 rounded-lg">
                            <Receipt className="h-4 w-4 text-purple-400" />
                          </div>
                          <div>
                            <h4 className="font-medium text-white">
                              {compra.concepto}
                            </h4>
                            {compra.notas && (
                              <p className="mt-1 max-w-2xl text-xs text-amber-200/70">
                                {compra.notas}
                              </p>
                            )}
                            <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                              <span>{compra.categoria}</span>
                              <span>•</span>
                              <span>{compra.metodo}</span>
                              <span>•</span>
                              <span>{compra.frecuenciaPago || 'mensual'}</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-slate-400">
                              {compra.cuotasPagadas} de {compra.cuotasTotales}{' '}
                              cuotas pagadas
                            </span>
                            {proximaCuota && (
                              <span className="text-slate-300 font-medium">
                                Próxima: {formatEuro(proximaCuota.monto)}
                              </span>
                            )}
                          </div>
                          <div className="w-full bg-slate-700 rounded-full h-1.5">
                            <div
                              className="h-1.5 rounded-full bg-gradient-to-r from-purple-500 to-pink-500"
                              style={{ width: `${porcentaje}%` }}
                            ></div>
                          </div>
                          <div className="flex items-center justify-between text-xs mt-1">
                            <span className="text-slate-400">
                              Total: {formatEuro(compra.montoTotal)}
                            </span>
                            <span className="text-slate-400">
                              Restan: {cuotasRestantes} cuotas ·{' '}
                              {formatEuro(
                                sumMoney(
                                  (compra.historialCuotas || []).filter(
                                    (cuota) => !cuota.pagada,
                                  ),
                                  (cuota) => cuota.monto || 0,
                                ),
                              )}
                            </span>
                          </div>
                          <div className="mt-4 rounded-lg border border-white/10 bg-slate-950/40 p-3">
                            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                              Historial completo de cuotas
                            </div>
                            <div className="space-y-2">
                              {(compra.historialCuotas || []).map((cuota) => (
                                <div
                                  key={cuota.numero}
                                  className="grid grid-cols-1 items-center gap-2 border-b border-white/[0.06] py-2 last:border-0 sm:grid-cols-[minmax(0,1fr)_auto]"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-slate-200">
                                        Cuota {cuota.numero} de{' '}
                                        {compra.cuotasTotales}
                                      </span>
                                      <span className="capitalize text-slate-400">
                                        {formatearMesCuota(
                                          editingCalendarioId === compra.id
                                            ? historialEditable.find(
                                                (item) =>
                                                  item.numero === cuota.numero,
                                              )?.fecha || cuota.fecha
                                            : cuota.fecha,
                                        )}
                                      </span>
                                      <span
                                        className={
                                          cuota.pagada
                                            ? 'text-emerald-300'
                                            : 'text-amber-300'
                                        }
                                      >
                                        {cuota.pagada ? 'Pagada' : 'Pendiente'}
                                      </span>
                                    </div>
                                    {editingCalendarioId === compra.id && (
                                      <label className="mt-2 block text-[11px] text-slate-400">
                                        Fecha de vencimiento
                                        <FinanceDatePicker
                                          value={
                                            historialEditable.find(
                                              (item) =>
                                                item.numero === cuota.numero,
                                            )?.fecha ||
                                            cuota.fecha ||
                                            ''
                                          }
                                          disabled={Boolean(
                                            cuota.pagada || cuota.transactionId,
                                          )}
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
                                      <label className="text-[11px] text-slate-400">
                                        Importe (€)
                                        <input
                                          type="number"
                                          min="0.01"
                                          step="0.01"
                                          value={
                                            historialEditable.find(
                                              (item) =>
                                                item.numero === cuota.numero,
                                            )?.monto ?? cuota.monto
                                          }
                                          disabled={Boolean(
                                            cuota.pagada || cuota.transactionId,
                                          )}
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
                                  Los importes deben sumar{' '}
                                  {formatEuro(Number(compra.montoTotal))}. Los
                                  pagos vinculados están bloqueados.
                                </span>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCalendarioId(null)
                                      setHistorialEditable([])
                                    }}
                                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300"
                                  >
                                    Cancelar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      guardarCalendarioCuotas(compra)
                                    }
                                    className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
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
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-sky-300 hover:bg-slate-700"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Editar importes y fechas
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={() =>
                            proximaCuota &&
                            abrirDialogoPagoCuota(compra, proximaCuota)
                          }
                          disabled={!proximaCuota}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                            !proximaCuota
                              ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                              : 'bg-emerald-900/30 text-emerald-400 hover:bg-emerald-900/50'
                          }`}
                        >
                          <Check className="h-3 w-3 inline mr-1" />
                          Marcar pagada
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => abrirEdicionCompraCuotas(compra)}
                            className="rounded-lg bg-sky-900/30 p-1.5 text-sky-300 hover:bg-sky-900/50"
                            title="Editar plan"
                            aria-label="Editar plan"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() =>
                              toggleActivoCompraCuotas(compra.id, compra.activo)
                            }
                            className={`p-1.5 rounded-lg transition ${
                              compra.activo
                                ? 'bg-emerald-900/30 text-emerald-400 hover:bg-emerald-900/50'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                            }`}
                            title={compra.activo ? 'Desactivar' : 'Activar'}
                          >
                            {compra.activo ? (
                              <Eye className="h-4 w-4" />
                            ) : (
                              <EyeOff className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            onClick={() =>
                              eliminarCompraCuotas(compra.id, compra.concepto)
                            }
                            className="p-1.5 rounded-lg bg-red-900/30 text-red-400 hover:bg-red-900/50 transition"
                            title="Eliminar"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
