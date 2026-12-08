import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Pencil,
  ShoppingBag,
  Trash2,
} from 'lucide-react'
import FixedPaymentHistory from '@/components/configuracion/FixedPaymentHistory'

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

export default function PagosFijosSection({
  pagosFijos,
  open,
  onToggle,
  onPay,
  onToggleActive,
  onEdit,
  onDelete,
  onForgetMerchants,
}) {
  const activeCount = pagosFijos.filter((payment) => payment.activo).length

  return (
    <section
      id="pagos-fijos"
      className="mb-8 scroll-mt-24 overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 shadow-sm"
    >
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <span className="font-semibold text-white">
            Pagos Fijos Configurados
          </span>
          <span className="rounded bg-slate-900 px-2 py-1 text-xs text-slate-400">
            {pagosFijos.length} en total • {activeCount} activos
          </span>
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls="pagos-fijos-panel"
          aria-label={open ? 'Ocultar pagos fijos' : 'Mostrar pagos fijos'}
          className="rounded-lg p-2 transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          {open ? (
            <ChevronDown
              className="h-5 w-5 text-slate-400"
              aria-hidden="true"
            />
          ) : (
            <ChevronRight
              className="h-5 w-5 text-slate-400"
              aria-hidden="true"
            />
          )}
        </button>
      </div>

      {open && (
        <div
          id="pagos-fijos-panel"
          className="border-t border-white/[0.06] px-6 py-4"
        >
          {pagosFijos.length === 0 ? (
            <div className="py-8 text-center">
              <ShoppingBag
                className="mx-auto mb-3 h-12 w-12 text-slate-400"
                aria-hidden="true"
              />
              <p className="text-sm text-slate-400">
                No hay pagos fijos configurados
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Usa el botón "Nuevo pago fijo" para agregar uno
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-full">
                <caption className="sr-only">Pagos fijos configurados</caption>
                <thead className="bg-slate-800/50">
                  <tr>
                    <th
                      scope="col"
                      className="px-4 py-2 text-left text-xs font-medium uppercase tracking-wider text-slate-400"
                    >
                      Nombre
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2 text-left text-xs font-medium uppercase tracking-wider text-slate-400"
                    >
                      Monto
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2 text-left text-xs font-medium uppercase tracking-wider text-slate-400"
                    >
                      Categoría
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2 text-left text-xs font-medium uppercase tracking-wider text-slate-400"
                    >
                      Estado
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2 text-left text-xs font-medium uppercase tracking-wider text-slate-400"
                    >
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {pagosFijos.map((pago) => (
                    <tr key={pago.id} className="hover:bg-slate-800/30">
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="text-sm font-medium text-white">
                          {pago.nombre}
                        </div>
                        {pago.notas && (
                          <p className="mt-1 max-w-md whitespace-normal text-xs text-slate-400">
                            {pago.notas}
                          </p>
                        )}
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span className="capitalize">{pago.frecuencia}</span>
                          <span>•</span>
                          <span>{pago.metodo}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="text-sm font-bold text-red-400">
                          {pago.montoVariable ? '≈ ' : ''}
                          {formatEuro(pago.monto)}
                        </div>
                        {pago.montoVariable && (
                          <div className="text-[11px] text-slate-400">
                            Importe variable · media de los últimos pagos
                          </div>
                        )}
                        <div className="mt-1 text-xs text-slate-400">
                          Vence: {pago.fechaInicio || 'Sin fecha'}
                        </div>
                        <FixedPaymentHistory
                          pago={pago}
                          onForgetMerchants={onForgetMerchants}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-flex items-center rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                          {pago.categoria}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                            (pago.activo
                              ? 'bg-emerald-900/30 text-emerald-400'
                              : 'bg-slate-800 text-slate-400')
                          }
                        >
                          {pago.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex items-center gap-2">
                          {pago.activo &&
                            (pago.pagadoPeriodo ? (
                              <span className="rounded-lg bg-emerald-900/30 px-2 py-1 text-xs font-medium text-emerald-300">
                                Periodo pagado
                              </span>
                            ) : pago.periodoBloqueado ? (
                              <span className="rounded-lg bg-slate-800 px-2 py-1 text-xs text-slate-400">
                                Disponible {pago.fechaInicio}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onPay(pago)}
                                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500"
                              >
                                Marcar como pagado
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() => onToggleActive(pago.id, pago.activo)}
                            className={
                              'rounded-lg p-1.5 transition ' +
                              (pago.activo
                                ? 'bg-emerald-900/30 text-emerald-400 hover:bg-emerald-900/50'
                                : 'bg-slate-800 text-slate-400 hover:bg-slate-700')
                            }
                            title={pago.activo ? 'Desactivar' : 'Activar'}
                            aria-label={
                              pago.activo
                                ? 'Desactivar ' + pago.nombre
                                : 'Activar ' + pago.nombre
                            }
                          >
                            {pago.activo ? (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(pago)}
                            className="rounded-lg bg-sky-900/30 p-1.5 text-sky-300 transition hover:bg-sky-900/50"
                            title="Editar"
                            aria-label={'Editar ' + pago.nombre}
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(pago.id, pago.nombre)}
                            className="rounded-lg bg-red-900/30 p-1.5 text-red-400 transition hover:bg-red-900/50"
                            title="Eliminar"
                            aria-label={'Eliminar ' + pago.nombre}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
