import { Download, Receipt, Trash2 } from 'lucide-react'
import FinanceSelect from '@/components/ui/FinanceSelect'
import ExportStatus from '@/components/ui/ExportStatus'
import { categoryIcon, formatEuros } from '@/components/gastos/expense-format'

/** Historial de gastos agrupado por día, con editar y anular. */
export default function ExpenseList({
  filtroMetodo,
  setFiltroMetodo,
  exportarCSV,
  exporting,
  exportStatus,
  clearExportStatus,
  gastosFiltrados,
  grupos,
  focusedExpense,
  saving,
  editarGasto,
  eliminarGasto,
  filtroCategoria,
  busqueda,
  totalListado,
}) {
  return (
    <section aria-label="Todos los gastos" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-100">Movimientos</h2>
        <div className="flex items-center gap-1">
          <label className="relative">
            <span className="sr-only">Método de pago</span>
            <FinanceSelect
              value={filtroMetodo}
              onChange={(e) => setFiltroMetodo(e.target.value)}
              className="min-h-9 rounded-lg border border-white/10 bg-slate-900 px-2.5 text-xs text-slate-300 outline-none"
            >
              <option value="">Todos los métodos</option>
              <option value="Tarjeta">Tarjeta</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Bizum">Bizum</option>
              <option value="App">App</option>
              <option value="Efectivo">Efectivo</option>
            </FinanceSelect>
          </label>
          <button
            type="button"
            onClick={exportarCSV}
            disabled={!gastosFiltrados.length || exporting}
            aria-busy={exporting}
            aria-label="Exportar gastos a CSV"
            title="Exportar gastos a CSV"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100 disabled:opacity-30"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>
      <ExportStatus status={exportStatus} onDismiss={clearExportStatus} />

      {gastosFiltrados.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-white/[0.06] bg-slate-900 px-5 py-12 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-slate-400">
            <Receipt className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-200">
            No hay gastos en este periodo
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Cambia el periodo o los filtros, o registra un nuevo gasto.
          </p>
        </div>
      ) : (
        <div role="list" aria-label="Movimientos de gastos">
          {grupos.map((grupo) => (
            <div key={grupo.key} role="presentation">
              <p className="mb-0.5 mt-5 flex justify-between text-xs font-semibold text-slate-400">
                <span>{grupo.label}</span>
                <span className="tabular-nums text-rose-400">
                  −{formatEuros(grupo.total)}
                </span>
              </p>
              {grupo.items.map((gasto, index) => {
                const cuentaNombre = String(gasto.cuenta || '').trim()
                const focused =
                  focusedExpense &&
                  String(gasto.concepto || '')
                    .trim()
                    .toLocaleLowerCase('es') === focusedExpense.merchant &&
                  Math.round(Number(gasto.monto || 0) * 100) ===
                    focusedExpense.amountCents
                const CategoryIcon = categoryIcon(gasto.categoria)
                return (
                  <article
                    role="listitem"
                    key={gasto.id}
                    data-finanzas-expense-focus={focused ? 'true' : undefined}
                    className={`flex min-w-0 items-center gap-3 py-3 ${index > 0 ? 'border-t border-white/[0.06]' : ''} ${focused ? '-mx-2 rounded-xl bg-emerald-500/10 px-2 ring-1 ring-inset ring-emerald-400/50' : ''}`}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => editarGasto(gasto)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-60"
                      title="Editar gasto"
                      aria-label={`Editar gasto ${gasto.concepto || ''}`}
                    >
                      <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-slate-800 text-slate-300">
                        <CategoryIcon
                          className="h-[17px] w-[17px]"
                          strokeWidth={1.8}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-100">
                          {gasto.concepto}
                        </span>
                        <span className="block truncate text-xs text-slate-400">
                          {gasto.categoria || 'Sin categoría'} ·{' '}
                          <span aria-label="Cuenta de salida">
                            {cuentaNombre || 'Sin cuenta registrada'}
                          </span>
                          {gasto.metodo ? ' · ' + gasto.metodo : ''}
                        </span>
                      </span>
                      <strong className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-rose-400">
                        −{formatEuros(gasto.monto)}
                      </strong>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => eliminarGasto(gasto)}
                      className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
                      title="Anular gasto"
                      aria-label={`Anular gasto ${gasto.concepto || ''}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </article>
                )
              })}
            </div>
          ))}
          {(filtroCategoria || busqueda) && (
            <p className="mt-4 flex justify-between border-t border-white/[0.06] pt-3 text-xs text-slate-400">
              <span>Total del listado</span>
              <span className="font-semibold tabular-nums text-rose-400">
                −{formatEuros(totalListado)}
              </span>
            </p>
          )}
        </div>
      )}
      <p className="mt-5 text-[11px] leading-5 text-slate-400">
        Solo se muestran cargos contabilizados en tus cuentas. Las cuotas y
        vencimientos pendientes no aparecen como gastos.
      </p>
    </section>
  )
}
