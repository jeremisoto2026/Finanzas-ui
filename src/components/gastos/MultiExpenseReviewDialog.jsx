import { LoaderCircle, Save, Trash2, X } from 'lucide-react'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategorySelect from '@/components/ui/CategorySelect'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { formatEuros } from '@/components/gastos/expense-format'

const fieldClass =
  'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'

/**
 * Varios gastos sacados de una frase o del dictado, para revisarlos y
 * guardarlos de una vez. Cada uno se puede corregir o quitar. Si alguno falla
 * al guardar, se queda en la lista con su error y los demás se guardan.
 */
export default function MultiExpenseReviewDialog({
  entries,
  setEntries,
  categorias,
  cuentasUsuario,
  saving,
  error,
  onSave,
  onClose,
}) {
  const activeAccounts = cuentasUsuario.filter(
    (account) => account.isActive !== false,
  )
  const total = entries.reduce((sum, entry) => {
    const amount = Number(String(entry.monto || 0).replace(',', '.'))
    return sum + (Number.isFinite(amount) ? Math.round(amount * 100) : 0)
  }, 0)
  const update = (key, patch) =>
    setEntries((current) =>
      current.map((entry) =>
        entry.key === key ? { ...entry, ...patch, error: '' } : entry,
      ),
    )
  const remove = (key) =>
    setEntries((current) => current.filter((entry) => entry.key !== key))

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSave()
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="multi-expense-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
              Revisa antes de guardar
            </p>
            <h2
              id="multi-expense-title"
              className="mt-1 text-xl font-bold text-white"
            >
              {entries.length} gastos ·{' '}
              <span className="tabular-nums">{formatEuros(total / 100)}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ol className="finance-stagger space-y-3">
          {entries.map((entry, index) => (
            <li
              key={entry.key}
              data-collapse-id={'multi-' + entry.key}
              className={
                'rounded-xl border bg-slate-950/40 p-3 ' +
                (entry.error ? 'border-rose-400/40' : 'border-white/[0.06]')
              }
            >
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-300">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <input
                    aria-label={`Concepto del gasto ${index + 1}`}
                    value={entry.concepto}
                    onChange={(event) =>
                      update(entry.key, { concepto: event.target.value })
                    }
                    placeholder="Concepto…"
                    autoComplete="off"
                    className={fieldClass}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => remove(entry.key)}
                  disabled={saving || entries.length === 1}
                  aria-label={`Quitar el gasto ${index + 1}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  aria-label={`Importe del gasto ${index + 1}`}
                  value={entry.monto}
                  onChange={(event) =>
                    update(entry.key, { monto: event.target.value })
                  }
                  inputMode="decimal"
                  autoComplete="off"
                  className={fieldClass + ' text-right tabular-nums'}
                />
                <FinanceDatePicker
                  aria-label={`Fecha del gasto ${index + 1}`}
                  value={entry.fecha}
                  onChange={(event) =>
                    update(entry.key, { fecha: event.target.value })
                  }
                  className={fieldClass}
                />
                <div className="col-span-2">
                  <CategorySelect
                    direction="expense"
                    aria-label={`Categoría del gasto ${index + 1}`}
                    value={entry.categoria}
                    onChange={(event) =>
                      update(entry.key, { categoria: event.target.value })
                    }
                    className={fieldClass}
                  >
                    {categorias.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </CategorySelect>
                </div>
                <div className="col-span-2">
                  <FinanceSelect
                    aria-label={`Cuenta del gasto ${index + 1}`}
                    value={entry.cuentaId}
                    onChange={(event) =>
                      update(entry.key, { cuentaId: event.target.value })
                    }
                    className={fieldClass}
                  >
                    <option value="">Elige la cuenta</option>
                    {activeAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </FinanceSelect>
                </div>
              </div>
              {entry.error && (
                <p role="alert" className="mt-2 text-xs text-rose-300">
                  {entry.error}
                </p>
              )}
            </li>
          ))}
        </ol>

        {error && (
          <p
            key={error}
            role="alert"
            className="finance-shake mt-4 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] p-3 text-sm text-rose-200"
          >
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-12 rounded-xl border border-slate-700 px-5 text-sm font-semibold text-slate-300 transition hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || entries.length === 0}
            className="finance-spring inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            {saving ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {saving
              ? 'Guardando…'
              : `Guardar ${entries.length} ${entries.length === 1 ? 'gasto' : 'gastos'}`}
          </button>
        </div>
      </form>
    </div>
  )
}
