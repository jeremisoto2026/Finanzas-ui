import SwipeRow from '@/components/ui/SwipeRow'
import { ChevronRight, Wallet } from 'lucide-react'
import FinanceSelect from '@/components/ui/FinanceSelect'
import ExportStatus from '@/components/ui/ExportStatus'
import ExportMenu from '@/components/ui/ExportMenu'
import { categoryIcon, formatEuros } from './income-format'

export default function IncomeList({
  filtroMetodo,
  setFiltroMetodo,
  metodosDisponibles,
  exportar,
  ingresosFiltrados,
  exporting,
  exportStatus,
  clearExportStatus,
  grupos,
  saving,
  editarIngreso,
  anularIngreso,
}) {
  return (
    <section aria-label="Todos los ingresos" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-100">Movimientos</h2>
        <div className="flex items-center gap-1">
          <label className="relative">
            <span className="sr-only">Método de recepción</span>
            <FinanceSelect
              value={filtroMetodo}
              compact
              onChange={(e) => setFiltroMetodo(e.target.value)}
              className="border-white/10 bg-slate-900 text-slate-300"
            >
              <option value="">Todos los métodos</option>
              {metodosDisponibles.map((metodo) => (
                <option key={metodo} value={metodo}>
                  {metodo}
                </option>
              ))}
            </FinanceSelect>
          </label>
          <ExportMenu
            kind="income"
            onExport={exportar}
            disabled={!ingresosFiltrados.length}
            exporting={exporting}
          />
        </div>
      </div>
      <ExportStatus status={exportStatus} onDismiss={clearExportStatus} />

      {ingresosFiltrados.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-white/[0.06] bg-slate-900 px-5 py-12 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-slate-400">
            <Wallet className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-200">
            No hay ingresos en este periodo
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Cambia el periodo o los filtros, o registra un nuevo ingreso.
          </p>
        </div>
      ) : (
        <div role="list" aria-label="Movimientos de ingresos">
          {grupos.map((grupo) => (
            <div key={grupo.key} role="presentation">
              <p className="mb-0.5 mt-5 flex justify-between text-xs font-semibold text-slate-400">
                <span>{grupo.label}</span>
                <span className="tabular-nums text-emerald-400">
                  +{formatEuros(grupo.total)}
                </span>
              </p>
              {grupo.items.map((ingreso, index) => {
                const cuentaNombre = String(ingreso.cuenta || '').trim()
                const CategoryIcon = categoryIcon(ingreso.categoria)
                return (
                  <SwipeRow
                    role="listitem"
                    key={ingreso.id}
                    rowId={'income-' + ingreso.id}
                    disabled={saving}
                    onEdit={() => editarIngreso(ingreso)}
                    onAnular={
                      anularIngreso ? () => anularIngreso(ingreso) : undefined
                    }
                    className={`min-w-0 ${index > 0 ? 'border-t border-white/[0.06]' : ''}`}
                  >
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => editarIngreso(ingreso)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-60"
                      title="Editar ingreso"
                      aria-label={`Editar ingreso ${ingreso.concepto || ''}`}
                    >
                      <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-emerald-400/10 text-emerald-300">
                        <CategoryIcon
                          className="h-[17px] w-[17px]"
                          strokeWidth={1.8}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-100">
                          {ingreso.concepto}
                        </span>
                        <span className="block truncate text-xs text-slate-400">
                          {ingreso.categoria || 'Sin categoría'} ·{' '}
                          <span aria-label="Cuenta de entrada">
                            {cuentaNombre || 'Sin cuenta registrada'}
                          </span>
                          {ingreso.metodo ? ' · ' + ingreso.metodo : ''}
                        </span>
                      </span>
                      <strong className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-emerald-400">
                        +{formatEuros(ingreso.monto)}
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
        </div>
      )}
      <p className="mt-4 text-xs text-slate-400">
        Solo se muestran ingresos contabilizados en tus cuentas; las previsiones
        no alteran tus saldos.
      </p>
    </section>
  )
}
