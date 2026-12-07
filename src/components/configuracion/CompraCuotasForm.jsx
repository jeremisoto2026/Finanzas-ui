import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { AlertCircle, Calculator, Calendar, Euro, Save, X } from 'lucide-react'

export default function CompraCuotasForm({
  mostrarFormCuotas,
  cuotasFormRef,
  editingCompraCuotasId,
  setMostrarFormCuotas,
  setEditingCompraCuotasId,
  compraCuotas,
  setCompraCuotas,
  categoriasConfiguracion,
  guardarCompraCuotas,
  guardandoCompraCuotas,
}) {
  return (
    <>
      {mostrarFormCuotas && (
        <div
          ref={cuotasFormRef}
          className="mb-6 scroll-mt-24 bg-slate-900 border border-white/[0.06] rounded-xl p-6"
        >
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-white">
              {editingCompraCuotasId
                ? 'Editar compra a cuotas'
                : 'Nueva compra a cuotas'}
            </h2>
            <button
              onClick={() => {
                setMostrarFormCuotas(false)
                setEditingCompraCuotasId(null)
              }}
              className="p-2 hover:bg-slate-800 rounded-lg transition"
            >
              <X className="h-5 w-5 text-slate-400" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="mb-4 p-3 bg-purple-900/20 border border-purple-800/50 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle className="h-4 w-4 text-purple-400" />
                <span className="text-sm text-purple-300 font-medium">
                  Sistema de cuotas variables
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Puedes definir montos diferentes para cada cuota. Si dejas
                vacías las cuotas específicas, el sistema distribuirá el monto
                total equitativamente.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Los inputs siguen igual... */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Concepto *
                </label>
                <input
                  type="text"
                  value={compraCuotas.concepto}
                  onChange={(e) =>
                    setCompraCuotas({
                      ...compraCuotas,
                      concepto: e.target.value,
                    })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                  placeholder="Ej: iPhone, Sofá, Curso online..."
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                  <Euro className="h-4 w-4" />
                  Monto total *
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <span className="text-slate-400">€</span>
                  </div>
                  <input
                    type="number"
                    value={compraCuotas.montoTotal}
                    onChange={(e) =>
                      setCompraCuotas({
                        ...compraCuotas,
                        montoTotal: e.target.value,
                      })
                    }
                    step="0.01"
                    className="w-full pl-10 pr-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                  <Calculator className="h-4 w-4" />
                  Total de cuotas *
                </label>
                <FinanceSelect
                  value={compraCuotas.cuotasTotales}
                  onChange={(e) =>
                    setCompraCuotas({
                      ...compraCuotas,
                      cuotasTotales: e.target.value,
                    })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24, 36].map(
                    (num) => (
                      <option key={num} value={num}>
                        {num} cuota{num !== 1 ? 's' : ''}
                      </option>
                    ),
                  )}
                </FinanceSelect>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Cuotas ya pagadas (deja 0 al crear)
                </label>
                <input
                  type="number"
                  value={compraCuotas.cuotasPagadas}
                  onChange={(e) =>
                    setCompraCuotas({
                      ...compraCuotas,
                      cuotasPagadas: e.target.value,
                    })
                  }
                  min="0"
                  max={compraCuotas.cuotasTotales}
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                  placeholder="0"
                />
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Al crear un plan, las cuotas empiezan pendientes. Para marcar
                  una como pagada se necesita registrar su fecha real y
                  comprobar el movimiento de cuenta.
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Monto primera cuota (opcional)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <span className="text-slate-400">€</span>
                  </div>
                  <input
                    type="number"
                    value={compraCuotas.montoPrimeraCuota}
                    onChange={(e) =>
                      setCompraCuotas({
                        ...compraCuotas,
                        montoPrimeraCuota: e.target.value,
                      })
                    }
                    step="0.01"
                    className="w-full pl-10 pr-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                    placeholder="Dejar vacío para distribución equitativa"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Monto última cuota (opcional)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <span className="text-slate-400">€</span>
                  </div>
                  <input
                    type="number"
                    value={compraCuotas.montoUltimaCuota}
                    onChange={(e) =>
                      setCompraCuotas({
                        ...compraCuotas,
                        montoUltimaCuota: e.target.value,
                      })
                    }
                    step="0.01"
                    className="w-full pl-10 pr-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white placeholder-slate-500 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                    placeholder="Dejar vacío para distribución equitativa"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Categoría
                </label>
                <FinanceSelect
                  value={compraCuotas.categoria}
                  onChange={(e) =>
                    setCompraCuotas({
                      ...compraCuotas,
                      categoria: e.target.value,
                    })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                >
                  {categoriasConfiguracion.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </FinanceSelect>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Método de pago
                </label>
                <FinanceSelect
                  value={compraCuotas.metodo}
                  onChange={(e) =>
                    setCompraCuotas({ ...compraCuotas, metodo: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                >
                  <option value="Tarjeta">Tarjeta</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Bizum">Bizum</option>
                  <option value="Efectivo">Efectivo</option>
                  <option value="PayPal">PayPal</option>
                </FinanceSelect>
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-300 mb-2">
                  <Calendar className="h-4 w-4" />
                  Fecha primera cuota
                </label>
                <FinanceDatePicker
                  value={compraCuotas.fechaInicio}
                  onChange={(e) =>
                    setCompraCuotas({
                      ...compraCuotas,
                      fechaInicio: e.target.value,
                    })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                  type="date"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Frecuencia de pago
                </label>
                <FinanceSelect
                  value={compraCuotas.frecuenciaPago}
                  onChange={(e) =>
                    setCompraCuotas({
                      ...compraCuotas,
                      frecuenciaPago: e.target.value,
                    })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                >
                  <option value="mensual">Mensual</option>
                  <option value="quincenal">Quincenal</option>
                  <option value="semanal">Semanal</option>
                  <option value="trimestral">Trimestral</option>
                </FinanceSelect>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Notas (opcional)
                </label>
                <textarea
                  rows={2}
                  value={compraCuotas.notas || ''}
                  onChange={(e) =>
                    setCompraCuotas({ ...compraCuotas, notas: e.target.value })
                  }
                  className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-lg text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setMostrarFormCuotas(false)
                  setEditingCompraCuotasId(null)
                }}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg font-medium transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={guardarCompraCuotas}
                disabled={guardandoCompraCuotas}
                aria-busy={guardandoCompraCuotas}
                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-400 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-emerald-400 text-emerald-950 rounded-xl font-semibold transition"
              >
                <Save className="h-4 w-4" />
                {guardandoCompraCuotas
                  ? 'Guardando...'
                  : editingCompraCuotasId
                    ? 'Guardar cambios'
                    : 'Crear compra a cuotas'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
