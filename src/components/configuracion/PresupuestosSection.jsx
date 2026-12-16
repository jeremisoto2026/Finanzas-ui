import { formatEuros } from '@/components/gastos/expense-format'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategorySelect from '@/components/ui/CategorySelect'
import { sumMoney } from '@/lib/finance-core'
import { suggestBudget } from '@/lib/budget-suggestions'
import { planBudgetCopy } from '@/lib/budget-copy'
import { localDateInputValue } from '@/lib/finance-core'
import { Wallet, Plus, Pencil, Trash2, Sparkles, Copy } from 'lucide-react'

const nombreMes = (month) =>
  new Date(month + '-01T12:00:00').toLocaleDateString('es-ES', {
    month: 'short',
  })

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

export default function PresupuestosSection({
  mostrarFormPresupuesto,
  setMostrarFormPresupuesto,
  editingPresupuestoId,
  setEditingPresupuestoId,
  presupuestoForm,
  presupuestoFormRef,
  setPresupuestoForm,
  categoriasConfiguracion,
  guardarPresupuesto,
  guardandoPresupuesto,
  abrirNuevoPresupuesto,
  totalPresupuestoMesProximo,
  mesProximoTexto,
  presupuestos,
  mesesPresupuesto,
  formatearPeriodo,
  gastosRegistrados,
  editarPresupuesto,
  eliminarPresupuesto,
  copiarPresupuestos,
  copiandoPresupuestos = false,
}) {
  const planCopia = planBudgetCopy(
    presupuestos,
    localDateInputValue().slice(0, 7),
  )
  const mesLargo = (month) =>
    new Date(month + '-01T12:00:00').toLocaleDateString('es-ES', {
      month: 'long',
      year: 'numeric',
    })
  // Al crear, se propone lo habitual en esa categoría los meses anteriores.
  const sugerencia = editingPresupuestoId
    ? null
    : suggestBudget(
        gastosRegistrados,
        presupuestoForm.category,
        presupuestoForm.month,
      )
  return (
    <>
      {/* PRESUPUESTOS VARIABLES: SON PLANIFICACIÓN, NO PAGOS CONFIRMADOS */}
      {mostrarFormPresupuesto && (
        <form
          ref={presupuestoFormRef}
          onSubmit={guardarPresupuesto}
          className="mb-4 scroll-mt-24 space-y-3 rounded-xl border border-sky-800/40 bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white">
              {editingPresupuestoId
                ? 'Editar presupuesto'
                : 'Nuevo presupuesto'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setMostrarFormPresupuesto(false)
                setEditingPresupuestoId(null)
              }}
              className="text-sm text-slate-400 hover:text-white"
            >
              Cerrar
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="text-sm text-slate-300">
              Mes
              <FinanceDatePicker
                required
                value={presupuestoForm.month}
                onChange={(e) =>
                  setPresupuestoForm({
                    ...presupuestoForm,
                    month: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
                type="month"
              />
            </label>
            <label className="text-sm text-slate-300">
              Categoría
              <CategorySelect
                direction="expense"
                required
                value={presupuestoForm.category}
                onChange={(e) =>
                  setPresupuestoForm({
                    ...presupuestoForm,
                    category: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
              >
                <option value="" disabled>
                  Selecciona una categoría
                </option>
                {categoriasConfiguracion.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </CategorySelect>
            </label>
            <label className="text-sm text-slate-300">
              Importe planificado (€)
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={presupuestoForm.amount}
                onChange={(e) =>
                  setPresupuestoForm({
                    ...presupuestoForm,
                    amount: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
              />
              {sugerencia && (
                <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() =>
                      setPresupuestoForm({
                        ...presupuestoForm,
                        amount: String(sugerencia.cents / 100),
                      })
                    }
                    className="finance-spring inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Usar {formatEuros(sugerencia.cents / 100)}
                  </button>
                  <span>
                    Lo habitual en{' '}
                    {sugerencia.months
                      .map(
                        (item) =>
                          nombreMes(item.month) +
                          ' ' +
                          formatEuros(item.cents / 100),
                      )
                      .join(' · ')}
                  </span>
                </span>
              )}
            </label>
            <label className="text-sm text-slate-300">
              Notas
              <input
                value={presupuestoForm.notes}
                onChange={(e) =>
                  setPresupuestoForm({
                    ...presupuestoForm,
                    notes: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2 text-white"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setMostrarFormPresupuesto(false)
                setEditingPresupuestoId(null)
              }}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoPresupuesto}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {guardandoPresupuesto
                ? 'Guardando…'
                : editingPresupuestoId
                  ? 'Guardar cambios'
                  : 'Guardar presupuesto'}
            </button>
          </div>
        </form>
      )}

      <section
        id="presupuestos-mensuales"
        className="mb-8 scroll-mt-24 overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900 shadow-sm"
      >
        <div className="flex flex-col gap-4 border-b border-white/[0.06] px-4 py-4 sm:px-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <Wallet className="h-5 w-5 shrink-0 text-sky-400" />
              <span className="font-semibold text-white">
                Presupuestos mensuales
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
              El presupuesto es un límite de planificación: compara lo previsto
              con los gastos reales del mes. No aparta dinero, no modifica el
              saldo de una cuenta ni genera un movimiento. Para separar dinero
              real por objetivo, utiliza «Reservas».
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3 sm:justify-end">
            <span className="text-sm font-semibold text-sky-300">
              {formatEuro(totalPresupuestoMesProximo)} · {mesProximoTexto}
            </span>
            <button
              type="button"
              onClick={abrirNuevoPresupuesto}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-2 focus:ring-offset-slate-950"
            >
              <Plus className="h-4 w-4" />
              Nuevo presupuesto
            </button>
            {planCopia && copiarPresupuestos && (
              <button
                type="button"
                onClick={() => copiarPresupuestos(planCopia, mesLargo)}
                disabled={copiandoPresupuestos}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-sky-700/60 px-4 py-2 text-sm font-semibold text-sky-300 transition hover:bg-sky-500/10 focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-2 focus:ring-offset-slate-950 disabled:opacity-60"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                {copiandoPresupuestos
                  ? 'Copiando…'
                  : `Copiar a ${mesLargo(planCopia.targetMonth)}`}
              </button>
            )}
          </div>
        </div>
        {presupuestos.length === 0 ? (
          <p className="px-6 py-6 text-sm text-slate-400">
            No hay presupuestos registrados.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            {mesesPresupuesto.map((mes) => (
              <div
                key={mes}
                className="rounded-lg border border-white/[0.06] bg-slate-950/40 p-4"
              >
                <h3 className="mb-3 font-medium capitalize text-white">
                  {formatearPeriodo(mes)}
                </h3>
                <div className="space-y-3">
                  {presupuestos
                    .filter((item) => item.month === mes)
                    .map((item) => {
                      const gastoReal = sumMoney(
                        gastosRegistrados.filter(
                          (gasto) =>
                            gasto.categoria === item.category &&
                            String(gasto.fecha || '').slice(0, 7) ===
                              item.month,
                        ),
                        (gasto) => gasto.monto || 0,
                      )
                      const pendienteApartar = Math.max(
                        0,
                        Number(item.amount || 0) - gastoReal,
                      )
                      return (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-slate-900 p-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-200">
                              {item.category}
                            </p>
                            {item.notes && (
                              <p className="mt-1 text-xs text-slate-400">
                                {item.notes}
                              </p>
                            )}
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                              <span className="text-slate-400">
                                Gastado:{' '}
                                <strong className="font-semibold text-white">
                                  {formatEuro(gastoReal)}
                                </strong>
                              </span>
                              <span className="text-amber-300">
                                Pendiente de apartar:{' '}
                                <strong className="font-semibold">
                                  {formatEuro(pendienteApartar)}
                                </strong>
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="whitespace-nowrap text-sm font-semibold text-emerald-300">
                              {formatEuro(item.amount)}
                            </span>
                            <button
                              onClick={() => editarPresupuesto(item)}
                              className="rounded-lg bg-slate-800 p-1.5 text-sky-300 hover:bg-slate-700"
                              title="Editar presupuesto"
                              aria-label="Editar presupuesto"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => eliminarPresupuesto(item)}
                              className="rounded-lg bg-rose-950/30 p-1.5 text-rose-300 hover:bg-rose-900/40"
                              title="Eliminar presupuesto"
                              aria-label="Eliminar presupuesto"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                </div>
                <div className="mt-3 border-t border-white/[0.06] pt-3 text-right text-sm font-semibold text-white">
                  <span>
                    Total planificado:{' '}
                    {formatEuros(
                      sumMoney(
                        presupuestos.filter((item) => item.month === mes),
                        (item) => item.amount || 0,
                      ),
                    )}
                  </span>
                  <span className="ml-3 text-amber-300">
                    Por apartar:{' '}
                    {formatEuros(
                      sumMoney(
                        presupuestos.filter((item) => item.month === mes),
                        (item) => {
                          const spent = sumMoney(
                            gastosRegistrados.filter(
                              (gasto) =>
                                gasto.categoria === item.category &&
                                String(gasto.fecha || '').slice(0, 7) ===
                                  item.month,
                            ),
                            (gasto) => gasto.monto || 0,
                          )
                          return Math.max(0, item.amount - spent)
                        },
                      ),
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
