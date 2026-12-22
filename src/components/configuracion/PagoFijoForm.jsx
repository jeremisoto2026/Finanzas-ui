import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategorySelect from '@/components/ui/CategorySelect'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { Calendar, Euro, Save, X } from 'lucide-react'

export default function PagoFijoForm({
  mostrarFormPagoFijo,
  pagoFijoFormRef,
  editingPagoFijoId,
  setMostrarFormPagoFijo,
  setEditingPagoFijoId,
  pagoFijo,
  setPagoFijo,
  categoriasConfiguracion,
  guardarPagoFijo,
}) {
  return (
    <>
      {mostrarFormPagoFijo && (
        <div
          ref={pagoFijoFormRef}
          className="scroll-mt-24 rounded-2xl border border-emerald-400/20 bg-slate-900 p-5"
        >
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-white">
              {editingPagoFijoId ? 'Editar pago fijo' : 'Nuevo pago fijo'}
            </h2>
            <button
              onClick={() => {
                setMostrarFormPagoFijo(false)
                setEditingPagoFijoId(null)
              }}
              className="p-2 hover:bg-slate-800 rounded-lg transition"
            >
              <X className="h-5 w-5 text-slate-400" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Los inputs siguen igual... */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Nombre *
                </label>
                <input
                  type="text"
                  value={pagoFijo.nombre}
                  onChange={(e) =>
                    setPagoFijo({ ...pagoFijo, nombre: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
                  placeholder="Ej: Netflix, Alquiler…"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                  <Euro className="h-4 w-4" />
                  Monto *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <span className="text-slate-400">€</span>
                  </div>
                  <input
                    type="number"
                    value={pagoFijo.monto}
                    onChange={(e) =>
                      setPagoFijo({ ...pagoFijo, monto: e.target.value })
                    }
                    step="0.01"
                    className="w-full pl-10 pr-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Categoría
                </label>
                <CategorySelect
                  direction="expense"
                  value={pagoFijo.categoria}
                  onChange={(e) =>
                    setPagoFijo({ ...pagoFijo, categoria: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
                >
                  {categoriasConfiguracion.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </CategorySelect>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Método de pago
                </label>
                <FinanceSelect
                  value={pagoFijo.metodo}
                  onChange={(e) =>
                    setPagoFijo({ ...pagoFijo, metodo: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
                >
                  <option value="Tarjeta">Tarjeta</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Bizum">Bizum</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="PayPal">PayPal</option>
                </FinanceSelect>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Frecuencia
                </label>
                <FinanceSelect
                  value={pagoFijo.frecuencia}
                  onChange={(e) =>
                    setPagoFijo({ ...pagoFijo, frecuencia: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
                >
                  <option value="semanal">Semanal</option>
                  <option value="quincenal">Quincenal</option>
                  <option value="mensual">Mensual</option>
                  <option value="trimestral">Trimestral</option>
                  <option value="anual">Anual</option>
                </FinanceSelect>
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                  <Calendar className="h-4 w-4" />
                  Próximo pago
                </label>
                <FinanceDatePicker
                  value={pagoFijo.fechaInicio}
                  onChange={(e) =>
                    setPagoFijo({ ...pagoFijo, fechaInicio: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
                  type="date"
                />
              </div>

              <div className="md:col-span-2 flex items-center gap-3 rounded-lg border border-white/10 bg-slate-800/50 p-3">
                <input
                  id="pago-fijo-notificacion"
                  type="checkbox"
                  checked={Boolean(pagoFijo.notificacion)}
                  onChange={(e) =>
                    setPagoFijo({ ...pagoFijo, notificacion: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                />
                <label
                  htmlFor="pago-fijo-notificacion"
                  className="cursor-pointer"
                >
                  <span className="block text-sm font-medium text-slate-200">
                    Recordarme este pago
                  </span>
                  <span className="block text-xs text-slate-400">
                    Aviso automático antes de su próximo vencimiento
                  </span>
                </label>
              </div>

              <div className="md:col-span-2 flex items-center gap-3 rounded-lg border border-white/10 bg-slate-800/50 p-3">
                <input
                  id="pago-fijo-variable"
                  type="checkbox"
                  checked={Boolean(pagoFijo.montoVariable)}
                  onChange={(e) =>
                    setPagoFijo({
                      ...pagoFijo,
                      montoVariable: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                />
                <label htmlFor="pago-fijo-variable" className="cursor-pointer">
                  <span className="block text-sm font-medium text-slate-200">
                    El importe cambia cada vez
                  </span>
                  <span className="block text-xs text-slate-400">
                    Para luz, agua, envíos… El importe previsto pasará a ser la
                    media de tus tres últimos pagos reales.
                  </span>
                </label>
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Notas (opcional)
                </label>
                <textarea
                  rows={2}
                  value={pagoFijo.notas || ''}
                  onChange={(e) =>
                    setPagoFijo({ ...pagoFijo, notas: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setMostrarFormPagoFijo(false)
                  setEditingPagoFijoId(null)
                }}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium transition"
              >
                Cancelar
              </button>
              <button
                onClick={guardarPagoFijo}
                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-semibold font-medium transition"
              >
                <Save className="h-4 w-4" />
                {editingPagoFijoId ? 'Guardar cambios' : 'Crear pago fijo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
