import { useState } from 'react'
import { formatEuros } from '@/components/gastos/expense-format'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategorySelect from '@/components/ui/CategorySelect'
import { suggestBudget } from '@/lib/budget-suggestions'
import { nextMonth, planBudgetCopyInto, previousMonth } from '@/lib/budget-copy'
import { budgetMonthStatus, daysLeftInMonth } from '@/lib/budget-month'
import { localDateInputValue } from '@/lib/finance-core'
import CategoryBadge from '@/components/ui/CategoryBadge'
import { useCategoryVisuals } from '@/hooks/useCategoryVisuals'
import {
  Plus,
  Pencil,
  Trash2,
  Sparkles,
  Copy,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'

const nombreMes = (month) =>
  new Date(month + '-01T12:00:00').toLocaleDateString('es-ES', {
    month: 'short',
  })

const mesLargo = (month) =>
  new Date(month + '-01T12:00:00').toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  })

const mesTitulo = (month) => {
  const texto = mesLargo(month)
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

const euros = (cents) => formatEuros(cents / 100)

// Colores por estado: dentro del límite, cerca (80 %) o pasado.
const LEVEL = {
  ok: { bar: 'bg-emerald-400', text: 'text-emerald-300' },
  warning: { bar: 'bg-amber-400', text: 'text-amber-300' },
  over: { bar: 'bg-rose-400', text: 'text-rose-300' },
}

function BudgetBar({ spentCents, plannedCents, level, label }) {
  const fill =
    plannedCents > 0
      ? Math.min(1, spentCents / plannedCents)
      : spentCents > 0
        ? 1
        : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fill * 100)}
      className="h-2 overflow-hidden rounded-full bg-white/[0.06]"
    >
      <div
        className={
          'h-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none ' +
          LEVEL[level].bar
        }
        style={{ transform: `scaleX(${fill})` }}
      />
    </div>
  )
}

function estadoTexto(item) {
  if (item.level === 'over') return 'Te has pasado ' + euros(-item.leftCents)
  if (item.leftCents === 0) return 'Has llegado al límite'
  return 'Te quedan ' + euros(item.leftCents)
}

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
  presupuestos,
  gastosRegistrados,
  editarPresupuesto,
  eliminarPresupuesto,
  copiarPresupuestos,
  copiandoPresupuestos = false,
}) {
  const categoryVisualFor = useCategoryVisuals()
  const mesActual = localDateInputValue().slice(0, 7)
  const [mes, setMes] = useState(mesActual)

  // Se puede ir desde el primer mes con presupuestos hasta el mes siguiente
  // al último (o al actual), para planificar con antelación.
  const meses = presupuestos.map((item) => item.month).filter(Boolean)
  const primerMes = [...meses, mesActual].sort()[0]
  const ultimoMes = nextMonth([...meses, mesActual].sort().pop())

  const estado = budgetMonthStatus({
    budgets: presupuestos,
    expenses: gastosRegistrados,
    month: mes,
  })
  const diasRestantes = daysLeftInMonth(mes)
  const esPasado = mes < mesActual
  const planCopia =
    estado.items.length === 0 ? planBudgetCopyInto(presupuestos, mes) : null

  // Al crear, se propone lo habitual en esa categoría los meses anteriores.
  const sugerencia = editingPresupuestoId
    ? null
    : suggestBudget(
        gastosRegistrados,
        presupuestoForm.category,
        presupuestoForm.month,
      )

  const cerrarFormulario = () => {
    setMostrarFormPresupuesto(false)
    setEditingPresupuestoId(null)
  }

  return (
    <>
      {mostrarFormPresupuesto && (
        <form
          ref={presupuestoFormRef}
          onSubmit={guardarPresupuesto}
          className="mb-3 scroll-mt-24 space-y-3 rounded-2xl border border-emerald-400/20 bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white">
              {editingPresupuestoId
                ? 'Editar presupuesto'
                : 'Nuevo presupuesto'}
            </h3>
            <button
              type="button"
              onClick={cerrarFormulario}
              className="min-h-10 px-2 text-sm text-slate-400 hover:text-white"
            >
              Cerrar
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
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
              Límite al mes (€)
              <input
                type="number"
                inputMode="decimal"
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
              <span className="mt-1 block text-xs text-slate-400">
                Se repetirá los meses siguientes hasta que lo cambies.
              </span>
            </label>
            <label className="text-sm text-slate-300">
              Nota (opcional)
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
              onClick={cerrarFormulario}
              className="min-h-10 rounded-xl bg-slate-800 px-4 text-sm text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoPresupuesto}
              className="min-h-10 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-60"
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
        aria-label="Presupuestos"
        className="scroll-mt-24 overflow-hidden rounded-2xl border border-white/[0.06] bg-slate-900"
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-6">
          <p className="min-w-0 text-xs leading-5 text-slate-400">
            Límites de gasto por categoría. No mueven dinero de tus cuentas.
          </p>
          <button
            type="button"
            onClick={() => abrirNuevoPresupuesto(mes)}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-sm font-semibold text-slate-100 transition hover:bg-white/[0.06]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Añadir
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 px-2 sm:px-4">
          <button
            type="button"
            onClick={() => setMes(previousMonth(mes))}
            disabled={mes <= primerMes}
            aria-label="Mes anterior"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-100 disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p
            className="text-sm font-semibold text-slate-100"
            aria-live="polite"
          >
            {mesTitulo(mes)}
          </p>
          <button
            type="button"
            onClick={() => setMes(nextMonth(mes))}
            disabled={mes >= ultimoMes}
            aria-label="Mes siguiente"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-100 disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {estado.items.length === 0 ? (
          <div className="px-4 pb-5 pt-2 text-center sm:px-6">
            <p className="text-sm text-slate-300">
              No hay presupuestos en {mesLargo(mes)}.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {planCopia && copiarPresupuestos && (
                <button
                  type="button"
                  onClick={() => copiarPresupuestos(planCopia, mesLargo)}
                  disabled={copiandoPresupuestos}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  {copiandoPresupuestos
                    ? 'Copiando…'
                    : 'Usar los de ' + mesLargo(planCopia.sourceMonth)}
                </button>
              )}
              <button
                type="button"
                onClick={() => abrirNuevoPresupuesto(mes)}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-slate-100 transition hover:bg-white/[0.06]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Crear presupuesto
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mx-4 mt-1 rounded-xl bg-slate-950/50 p-4 sm:mx-6">
              <p className="text-xs font-medium text-slate-400">
                {esPasado ? 'Gastado' : 'Gastado hasta hoy'}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-white">
                {euros(estado.spentCents)}
                <span className="text-sm font-medium text-slate-400">
                  {' '}
                  de {euros(estado.plannedCents)}
                </span>
              </p>
              <div className="mt-3">
                <BudgetBar
                  spentCents={estado.spentCents}
                  plannedCents={estado.plannedCents}
                  level={estado.level}
                  label={'Total gastado de ' + mesLargo(mes)}
                />
              </div>
              <p className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
                <span className={'font-semibold ' + LEVEL[estado.level].text}>
                  {estado.leftCents >= 0
                    ? (esPasado ? 'Sobraron ' : 'Te quedan ') +
                      euros(estado.leftCents)
                    : 'Te has pasado ' + euros(-estado.leftCents)}
                </span>
                <span
                  className={
                    estado.overCount > 0 ? 'text-rose-300' : 'text-slate-400'
                  }
                >
                  {estado.overCount > 0
                    ? estado.overCount +
                      (estado.overCount === 1
                        ? ' categoría pasada'
                        : ' categorías pasadas')
                    : diasRestantes
                      ? diasRestantes === 1
                        ? 'Último día del mes'
                        : 'Quedan ' + diasRestantes + ' días'
                      : 'Todo dentro del límite'}
                </span>
              </p>
            </div>

            <ul className="divide-y divide-white/[0.06] px-4 pb-2 pt-2 sm:px-6">
              {estado.items.map((item) => (
                <li key={item.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <CategoryBadge
                      visual={categoryVisualFor(item.category, 'expense')}
                      size={34}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {item.category}
                      </p>
                      {item.notes && (
                        <p className="truncate text-xs text-slate-400">
                          {item.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => editarPresupuesto(item)}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-100"
                        title="Editar presupuesto"
                        aria-label={'Editar presupuesto de ' + item.category}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => eliminarPresupuesto(item)}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300"
                        title="Eliminar presupuesto"
                        aria-label={'Eliminar presupuesto de ' + item.category}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2">
                    <BudgetBar
                      spentCents={item.spentCents}
                      plannedCents={item.plannedCents}
                      level={item.level}
                      label={'Gastado en ' + item.category}
                    />
                  </div>
                  <p className="mt-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className={'font-medium ' + LEVEL[item.level].text}>
                      {estadoTexto(item)}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-200">
                      {euros(item.spentCents)}
                      <span className="text-slate-400">
                        {' de '}
                        {euros(item.plannedCents)}
                      </span>
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  )
}
