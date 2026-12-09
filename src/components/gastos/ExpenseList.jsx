import EmptyState from '@/components/ui/EmptyState'
import SwipeRow from '@/components/ui/SwipeRow'
import { ChevronRight, Receipt } from 'lucide-react'
import FinanceSelect from '@/components/ui/FinanceSelect'
import ExportStatus from '@/components/ui/ExportStatus'
import ExportMenu from '@/components/ui/ExportMenu'
import { formatEuros } from '@/components/gastos/expense-format'
import CategoryBadge from '@/components/ui/CategoryBadge'
import { useCategoryVisuals } from '@/hooks/useCategoryVisuals'

/** Historial de gastos agrupado por día, con editar y anular. */
export default function ExpenseList({
  filtroMetodo,
  setFiltroMetodo,
  exportar,
  exporting,
  exportStatus,
  clearExportStatus,
  gastosFiltrados,
  grupos,
  focusedExpense,
  saving,
  editarGasto,
  anularGasto,
  filtroCategoria,
  busqueda,
  totalListado,
}) {
  const categoryVisualFor = useCategoryVisuals()
  return (
    <section aria-label="Todos los gastos" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-100">Movimientos</h2>
        <div className="flex items-center gap-1">
          <label className="relative">
            <span className="sr-only">Método de pago</span>
            <FinanceSelect
              value={filtroMetodo}
              compact
              onChange={(e) => setFiltroMetodo(e.target.value)}
              className="border-white/10 bg-slate-900 text-slate-300"
            >
              <option value="">Todos los métodos</option>
              <option value="Tarjeta">Tarjeta</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Bizum">Bizum</option>
              <option value="App">App</option>
              <option value="Efectivo">Efectivo</option>
            </FinanceSelect>
          </label>
          <ExportMenu
            kind="expense"
            onExport={exportar}
            disabled={!gastosFiltrados.length}
            exporting={exporting}
          />
        </div>
      </div>
      <ExportStatus status={exportStatus} onDismiss={clearExportStatus} />

      {gastosFiltrados.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No hay gastos en este periodo"
          description="Cambia el periodo o los filtros, o registra un nuevo gasto."
          className="mt-3"
        />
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
                const visual = categoryVisualFor(gasto.categoria, 'expense')
                return (
                  <SwipeRow
                    role="listitem"
                    key={gasto.id}
                    rowId={'expense-' + gasto.id}
                    disabled={saving}
                    onEdit={() => editarGasto(gasto)}
                    onAnular={
                      anularGasto ? () => anularGasto(gasto) : undefined
                    }
                    data-finanzas-expense-focus={focused ? 'true' : undefined}
                    className={`min-w-0 ${index > 0 ? 'border-t border-white/[0.06]' : ''} ${focused ? '-mx-2 rounded-xl ring-1 ring-inset ring-emerald-400/50 [&>div:last-child]:bg-emerald-950 [&>div:last-child]:px-2' : ''}`}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => editarGasto(gasto)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-60"
                      title="Editar gasto"
                      aria-label={`Editar gasto ${gasto.concepto || ''}`}
                    >
                      <CategoryBadge visual={visual} />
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
                          {gasto.etiquetas?.length ? (
                            <span className="text-emerald-300/80">
                              {' · ' +
                                gasto.etiquetas
                                  .map((tag) => '#' + tag)
                                  .join(' ')}
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <strong className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-rose-400">
                        −{formatEuros(gasto.monto)}
                      </strong>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-white/25"
                        aria-hidden="true"
                      />
                    </button>
                  </SwipeRow>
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
      <p className="mt-5 text-xs leading-5 text-slate-400">
        Solo se muestran cargos contabilizados en tus cuentas. Las cuotas y
        vencimientos pendientes no aparecen como gastos.
      </p>
    </section>
  )
}
