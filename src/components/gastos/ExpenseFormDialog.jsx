import { LoaderCircle, Save, Trash2, X } from 'lucide-react'
import SharedExpenseFields from '@/components/gastos/SharedExpenseFields'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategorySelect from '@/components/ui/CategorySelect'
import AccountMethodPicker from '@/components/ui/AccountMethodPicker'
import QuickEntryBox from '@/components/gastos/QuickEntryBox'
import AffordabilityHint from '@/components/gastos/AffordabilityHint'

/** Formulario modal para registrar o editar un gasto. */
export default function ExpenseFormDialog({
  nuevoGasto,
  setNuevoGasto,
  editingGastoId,
  saving,
  formError,
  categorias,
  cuentasUsuario,
  cuentasLoading,
  cuentasError,
  cargarCuentasUsuario,
  guardarGasto,
  onAnular,
  onClose,
  onCancel,
  onApplyMany,
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <form
        onSubmit={guardarGasto}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-dialog-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-300">
              Libro de gastos
            </p>
            <h2
              id="expense-dialog-title"
              className="mt-1 text-xl font-semibold text-white"
            >
              {editingGastoId ? 'Editar gasto' : 'Registrar gasto'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              El movimiento se reflejará en el saldo de la cuenta seleccionada.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar formulario"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {!editingGastoId && (
          <QuickEntryBox
            accounts={cuentasUsuario}
            categories={categorias}
            onApply={(fields) =>
              setNuevoGasto((current) => ({ ...current, ...fields }))
            }
            onApplyMany={onApplyMany}
          />
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-slate-300 md:col-span-2">
            Importe (€)
            <span className="relative mt-1.5 block">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-semibold text-rose-300"
              >
                −
              </span>
              <input
                required
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={nuevoGasto.monto}
                onChange={(e) =>
                  setNuevoGasto({ ...nuevoGasto, monto: e.target.value })
                }
                placeholder="0,00"
                className="finance-amount-input w-full rounded-2xl border border-slate-700 bg-slate-950 py-3.5 pl-10 pr-12 text-3xl font-bold tabular-nums text-white outline-none transition placeholder:text-slate-700 focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xl font-semibold text-slate-400"
              >
                €
              </span>
            </span>
          </label>
          {!editingGastoId && (
            <AffordabilityHint
              amount={nuevoGasto.monto}
              concept={nuevoGasto.concepto}
              date={nuevoGasto.fecha}
            />
          )}
          <label className="text-sm font-medium text-slate-300 md:col-span-2">
            Concepto
            <input
              required
              value={nuevoGasto.concepto}
              onChange={(e) =>
                setNuevoGasto({ ...nuevoGasto, concepto: e.target.value })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20"
              placeholder="Ej. Compra de comida"
            />
          </label>
          <label className="text-sm font-medium text-slate-300">
            Fecha
            <FinanceDatePicker
              required
              value={nuevoGasto.fecha}
              onChange={(e) =>
                setNuevoGasto({ ...nuevoGasto, fecha: e.target.value })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20"
              type="date"
            />
          </label>
          <label className="text-sm font-medium text-slate-300">
            Categoría
            <CategorySelect
              direction="expense"
              value={nuevoGasto.categoria}
              onChange={(e) =>
                setNuevoGasto({ ...nuevoGasto, categoria: e.target.value })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20"
            >
              {categorias.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </CategorySelect>
          </label>
          <div className="md:col-span-2">
            <AccountMethodPicker
              kind="expense"
              accounts={cuentasUsuario}
              accountId={nuevoGasto.cuentaId}
              method={nuevoGasto.metodo}
              editing={Boolean(editingGastoId)}
              loading={cuentasLoading}
              accountLabel="¿De qué cuenta salió el dinero?"
              methodLabel="¿Cómo pagaste?"
              hint="El importe se descontará del saldo de esta cuenta."
              onChange={({ cuentaId, metodo }) =>
                setNuevoGasto((current) => ({ ...current, cuentaId, metodo }))
              }
            >
              {cuentasError && (
                <span
                  role="alert"
                  className="mt-2 flex flex-wrap items-center gap-2 text-xs font-normal text-rose-300"
                >
                  {cuentasError}
                  <button
                    type="button"
                    onClick={() => void cargarCuentasUsuario()}
                    className="rounded-lg border border-rose-700/60 px-2 py-1 font-semibold text-rose-200 hover:bg-rose-950/40"
                  >
                    Volver a cargar
                  </button>
                </span>
              )}
            </AccountMethodPicker>
          </div>
        </div>
        {!editingGastoId && (
          <SharedExpenseFields
            value={nuevoGasto.compartidoCon || ''}
            amount={nuevoGasto.monto}
            onChange={(compartidoCon) =>
              setNuevoGasto((current) => ({ ...current, compartidoCon }))
            }
          />
        )}
        {formError && (
          <p
            key={formError}
            role="alert"
            className="finance-shake mt-4 rounded-xl border border-rose-800/50 bg-rose-950/30 px-3 py-2.5 text-sm text-rose-200"
          >
            {formError}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-800 pt-4 sm:flex-row sm:justify-end">
          {onAnular && (
            <button
              type="button"
              disabled={saving}
              onClick={onAnular}
              className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-50 sm:mr-auto"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Anular gasto
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="finance-spring inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <LoaderCircle
                className="h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            {saving
              ? 'Guardando…'
              : editingGastoId
                ? 'Guardar cambios'
                : 'Registrar gasto'}
          </button>
        </div>
      </form>
    </div>
  )
}
