import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategorySelect from '@/components/ui/CategorySelect'
import FinanceSelect from '@/components/ui/FinanceSelect'
import QuickEntryBox from '@/components/gastos/QuickEntryBox'
import { LoaderCircle, Save, Trash2, X } from 'lucide-react'

export default function IncomeFormDialog({
  formOpen,
  formDialogRef,
  setFormOpen,
  saving,
  setEditingIngresoId,
  guardarIngreso,
  onAnular,
  editingIngresoId,
  nuevoIngreso,
  setNuevoIngreso,
  categoriasDisponibles,
  cuentasLoading,
  cuentasUsuario,
  cuentasError,
  cargarCuentasUsuario,
  formError,
  setFormError,
  repaymentSlot = null,
}) {
  return (
    <>
      {formOpen && (
        <div
          ref={formDialogRef}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setFormOpen(false)
              setEditingIngresoId(null)
            }
          }}
        >
          <form
            onSubmit={guardarIngreso}
            role="dialog"
            aria-modal="true"
            aria-labelledby="income-dialog-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
                  Libro de ingresos
                </p>
                <h2
                  id="income-dialog-title"
                  className="mt-1 text-xl font-semibold text-white"
                >
                  {editingIngresoId ? 'Editar ingreso' : 'Registrar ingreso'}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  El cambio actualizará el movimiento y el saldo de la cuenta.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false)
                  setEditingIngresoId(null)
                }}
                className="rounded-xl border border-slate-700 p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                aria-label="Cerrar formulario"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {!editingIngresoId && (
              <QuickEntryBox
                kind="income"
                accounts={cuentasUsuario}
                categories={categoriasDisponibles}
                onApply={(fields) =>
                  setNuevoIngreso((current) => ({ ...current, ...fields }))
                }
              />
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-300 md:col-span-2">
                Concepto
                <input
                  required
                  value={nuevoIngreso.concepto}
                  onChange={(e) =>
                    setNuevoIngreso({
                      ...nuevoIngreso,
                      concepto: e.target.value,
                    })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  placeholder="Ej. Nómina de noviembre"
                />
              </label>
              <label className="text-sm font-medium text-slate-300">
                Importe (€)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={nuevoIngreso.monto}
                  onChange={(e) =>
                    setNuevoIngreso({ ...nuevoIngreso, monto: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </label>
              <label className="text-sm font-medium text-slate-300">
                Fecha
                <FinanceDatePicker
                  required
                  value={nuevoIngreso.fecha}
                  onChange={(e) =>
                    setNuevoIngreso({ ...nuevoIngreso, fecha: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  type="date"
                />
              </label>
              <label className="text-sm font-medium text-slate-300">
                Categoría
                <CategorySelect
                  direction="income"
                  value={nuevoIngreso.categoria}
                  onChange={(e) =>
                    setNuevoIngreso({
                      ...nuevoIngreso,
                      categoria: e.target.value,
                    })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                >
                  {categoriasDisponibles.map((categoria) => (
                    <option key={categoria} value={categoria}>
                      {categoria}
                    </option>
                  ))}
                </CategorySelect>
              </label>
              <label className="text-sm font-medium text-slate-300">
                ¿En qué cuenta recibiste el ingreso?
                <FinanceSelect
                  required
                  value={nuevoIngreso.cuentaId}
                  onChange={(e) =>
                    setNuevoIngreso({
                      ...nuevoIngreso,
                      cuentaId: e.target.value,
                    })
                  }
                  disabled={
                    cuentasLoading ||
                    (!editingIngresoId &&
                      !cuentasUsuario.some(
                        (account) => account.isActive !== false,
                      )) ||
                    (Boolean(editingIngresoId) && cuentasUsuario.length === 0)
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
                >
                  <option value="">
                    {cuentasLoading
                      ? 'Cargando cuentas…'
                      : cuentasUsuario.length
                        ? 'Selecciona una cuenta'
                        : 'No hay cuentas disponibles'}
                  </option>
                  {cuentasUsuario
                    .filter(
                      (account) =>
                        account.isActive !== false ||
                        account.id === nuevoIngreso.cuentaId,
                    )
                    .map((account) => (
                      <option
                        key={account.id}
                        value={account.id}
                        disabled={account.isActive === false}
                      >
                        {account.name}
                        {account.isActive === false
                          ? ' · Desactivada'
                          : ''} · {account.currencyCode || 'EUR'}
                      </option>
                    ))}
                </FinanceSelect>
                <span className="mt-1 block text-xs font-normal text-slate-400">
                  El importe se sumará al saldo de esta cuenta.
                </span>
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
              </label>
              <label className="text-sm font-medium text-slate-300">
                Método de recepción
                <FinanceSelect
                  value={nuevoIngreso.metodo}
                  onChange={(e) =>
                    setNuevoIngreso({ ...nuevoIngreso, metodo: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option>Transferencia</option>
                  <option>Bizum</option>
                  <option>Efectivo</option>
                  <option>Tarjeta</option>
                </FinanceSelect>
              </label>
            </div>
            {repaymentSlot}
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
                  Anular ingreso
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false)
                  setEditingIngresoId(null)
                  setFormError('')
                }}
                className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="finance-spring inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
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
                  : editingIngresoId
                    ? 'Guardar cambios'
                    : 'Registrar ingreso'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
