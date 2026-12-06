import FinanceSelect from '@/components/ui/FinanceSelect'
import { Filter, Calendar, CreditCard, Tag, ChevronDown } from 'lucide-react'

export default function ExpenseFilters({
  filtrosActivos,
  setFiltroMes,
  setFiltroMetodo,
  setFiltroCategoria,
  filtroMes,
  obtenerMesesDisponibles,
  formatearMesTexto,
  filtroMetodo,
  filtroCategoria,
  categorias,
}) {
  return (
    <>
      {/* FILTROS DEL HISTORIAL */}
      <section aria-label="Filtros de gastos" className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#12161c] shadow-lg shadow-black/10">
      <div className="flex flex-col gap-3 border-b border-slate-800/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-400/15 bg-rose-500/10 text-rose-300">
      <Filter className="h-4 w-4" />
      </span>
      <div>
      <h2 className="text-sm font-semibold text-white">Filtrar movimientos</h2>
      <p className="mt-0.5 text-xs text-slate-400">
      {filtrosActivos ? filtrosActivos + (filtrosActivos === 1 ? ' filtro activo' : ' filtros activos') : 'Consulta todos tus gastos o acota el periodo.'}
      </p>
      </div>
      </div>
      {filtrosActivos > 0 && (
      <button
      type="button"
      onClick={() => { setFiltroMes(''); setFiltroMetodo(''); setFiltroCategoria(''); }}
      className="self-start rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:bg-slate-800 sm:self-auto"
      >
      Limpiar filtros
      </button>
      )}
      </div>
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
      <label className="block min-w-0 text-xs font-semibold text-slate-300">
      <span className="mb-2 flex items-center gap-2"><Calendar className="h-3.5 w-3.5 text-rose-300" />Periodo</span>
      <span className="relative block">
      <FinanceSelect
      value={filtroMes}
      onChange={(e) => setFiltroMes(e.target.value)}
      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-3 pr-9 text-sm text-slate-100 outline-none transition focus:border-rose-400/70 focus:ring-2 focus:ring-rose-400/10"
      >
      <option value="">Todos los meses</option>
      {obtenerMesesDisponibles.map((mes) => (
      <option key={mes} value={mes}>{formatearMesTexto(mes)}</option>
      ))}
      </FinanceSelect>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      </span>
      </label>
      <label className="block min-w-0 text-xs font-semibold text-slate-300">
      <span className="mb-2 flex items-center gap-2"><CreditCard className="h-3.5 w-3.5 text-violet-300" />Método de pago</span>
      <span className="relative block">
      <FinanceSelect
      value={filtroMetodo}
      onChange={(e) => setFiltroMetodo(e.target.value)}
      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-3 pr-9 text-sm text-slate-100 outline-none transition focus:border-rose-400/70 focus:ring-2 focus:ring-rose-400/10"
      >
      <option value="">Todos los métodos</option>
      <option value="Tarjeta">Tarjeta</option>
      <option value="Transferencia">Transferencia</option>
      <option value="Bizum">Bizum</option>
      <option value="App">App</option>
      <option value="Efectivo">Efectivo</option>
      </FinanceSelect>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      </span>
      </label>
      <label className="block min-w-0 text-xs font-semibold text-slate-300 sm:col-span-2 xl:col-span-1">
      <span className="mb-2 flex items-center gap-2"><Tag className="h-3.5 w-3.5 text-amber-300" />Categoría</span>
      <span className="relative block">
      <FinanceSelect
      value={filtroCategoria}
      onChange={(e) => setFiltroCategoria(e.target.value)}
      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-3 pr-9 text-sm text-slate-100 outline-none transition focus:border-rose-400/70 focus:ring-2 focus:ring-rose-400/10"
      >
      <option value="">Todas las categorías</option>
      {categorias.map((category) => <option key={category} value={category}>{category}</option>)}
      </FinanceSelect>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      </span>
      </label>
      </div>
      </section>
    </>
  )
}
