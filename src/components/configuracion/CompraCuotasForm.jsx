import Collapsible from '@/components/ui/Collapsible'
import { useState } from 'react'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import CategorySelect from '@/components/ui/CategorySelect'
import FinanceSelect from '@/components/ui/FinanceSelect'
import {
  MAX_INSTALLMENTS,
  buildInstallmentPlanDraft,
} from '@/lib/installment-plan-draft'
import { CalendarDays, ChevronDown, Info, Save, X } from 'lucide-react'

const formatEuro = (value) =>
  new Intl.NumberFormat('es-ES', {
    style: 'currency',
    useGrouping: 'always',
    currency: 'EUR',
  }).format(Number(value || 0))

const formatFecha = (fecha) =>
  fecha
    ? new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : ''

const PLAZOS_RAPIDOS = [3, 6, 10, 12, 18, 24, 36]

const FRECUENCIAS = [
  { value: 'mensual', label: 'Mensual', plural: 'meses' },
  { value: 'quincenal', label: 'Quincenal', plural: 'quincenas' },
  { value: 'semanal', label: 'Semanal', plural: 'semanas' },
  { value: 'trimestral', label: 'Trimestral', plural: 'trimestres' },
]

const inputClass =
  'w-full rounded-lg border border-white/10 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 transition focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400'

function MoneyInput({ id, label, hint, value, onChange, placeholder }) {
  return (
    <label htmlFor={id} className="block text-sm font-medium text-slate-300">
      {label}
      <span className="relative mt-2 block">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClass} pr-10`}
          placeholder={placeholder || '0,00'}
        />
        <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-slate-400">
          €
        </span>
      </span>
      {hint && (
        <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-400">
          {hint}
        </span>
      )}
    </label>
  )
}

/** Vista previa del calendario: resumen y lista de cuotas que se van a crear. */
function CalendarioPrevio({ draft, frecuencia, precioContado }) {
  const [verTodas, setVerTodas] = useState(false)
  if (!draft) return null
  if (draft.error) {
    return (
      <div className="flex gap-2 rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-xs leading-5 text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{draft.error}</span>
      </div>
    )
  }
  const cuotas = draft.historialCuotas
  const importes = [...new Set(cuotas.map((cuota) => cuota.monto))]
  const plural =
    FRECUENCIAS.find((item) => item.value === frecuencia)?.plural || 'periodos'
  const coste =
    precioContado > 0
      ? Math.round((draft.montoTotal - precioContado) * 100) / 100
      : null
  const visibles =
    verTodas || cuotas.length <= 6
      ? cuotas
      : [...cuotas.slice(0, 3), null, cuotas.at(-1)]

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <CalendarDays className="h-4 w-4" />
        Así quedará el calendario
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-200">
        {cuotas.length === 1
          ? `Un pago de ${formatEuro(cuotas[0].monto)}`
          : importes.length === 1
            ? `${cuotas.length} cuotas de ${formatEuro(importes[0])}`
            : `${cuotas.length} cuotas de entre ${formatEuro(Math.min(...importes))} y ${formatEuro(Math.max(...importes))}`}{' '}
        · total <strong>{formatEuro(draft.montoTotal)}</strong>
        {cuotas.length > 1 && (
          <>
            {' '}
            · durante {cuotas.length} {plural}, hasta el{' '}
            {formatFecha(cuotas.at(-1).fecha)}
          </>
        )}
        .
      </p>
      {coste !== null && (
        <p
          className={`mt-1 text-xs ${coste > 0 ? 'text-amber-300' : 'text-emerald-300'}`}
        >
          {coste > 0
            ? `Financiarlo te cuesta ${formatEuro(coste)} más que pagarlo al contado (${((coste / precioContado) * 100).toFixed(1).replace('.', ',')} %).`
            : coste < 0
              ? `Pagas ${formatEuro(-coste)} menos que al contado.`
              : 'Sin intereses: pagas lo mismo que al contado.'}
        </p>
      )}
      <ul className="mt-3 divide-y divide-white/[0.06] text-xs">
        {visibles.map((cuota, index) =>
          cuota ? (
            <li
              key={cuota.numero}
              className="flex items-center justify-between gap-3 py-1.5"
            >
              <span className="text-slate-300">
                Cuota {cuota.numero} · {formatFecha(cuota.fecha)}
                {cuota.pagada && (
                  <span className="ml-2 text-emerald-300">
                    {cuota.transactionId ? 'Pagada' : 'Ya pagada'}
                  </span>
                )}
              </span>
              <span className="font-semibold text-white">
                {formatEuro(cuota.monto)}
              </span>
            </li>
          ) : (
            <li key={`hueco-${index}`} className="py-1.5 text-slate-400">
              …
            </li>
          ),
        )}
      </ul>
      {cuotas.length > 6 && (
        <button
          type="button"
          onClick={() => setVerTodas((value) => !value)}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:text-emerald-200"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition ${verTodas ? 'rotate-180' : ''}`}
          />
          {verTodas ? 'Ver menos' : `Ver las ${cuotas.length} cuotas`}
        </button>
      )}
    </div>
  )
}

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
  planActual = null,
}) {
  const [mostrarAvanzado, setMostrarAvanzado] = useState(false)
  if (!mostrarFormCuotas) return null

  const set = (patch) => setCompraCuotas({ ...compraCuotas, ...patch })
  const cerrar = () => {
    setMostrarFormCuotas(false)
    setEditingCompraCuotasId(null)
  }
  const editing = Boolean(editingCompraCuotasId)
  const porCuota = compraCuotas.modoImporte === 'cuota'
  const draft = buildInstallmentPlanDraft(compraCuotas, {
    planActual,
    editing,
  })
  const precioContado = Number(
    String(compraCuotas.precioContado || '').replace(',', '.'),
  )
  const tienePagadas = Boolean(
    planActual?.historialCuotas?.some(
      (cuota) => cuota.pagada || cuota.transactionId,
    ),
  )
  const avanzadoAbierto =
    mostrarAvanzado ||
    Boolean(compraCuotas.montoPrimeraCuota || compraCuotas.montoUltimaCuota)
  const plazo = Number.parseInt(compraCuotas.cuotasTotales, 10)

  return (
    <div
      ref={cuotasFormRef}
      className="scroll-mt-24 rounded-2xl border border-emerald-400/20 bg-slate-900 p-5"
    >
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">
          {editing ? 'Editar compra a cuotas' : 'Nueva compra a cuotas'}
        </h2>
        <button
          type="button"
          onClick={cerrar}
          className="rounded-lg p-2 transition hover:bg-slate-800"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5 text-slate-400" />
        </button>
      </div>

      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          guardarCompraCuotas()
        }}
      >
        <label className="block text-sm font-medium text-slate-300">
          ¿Qué has comprado? *
          <input
            type="text"
            value={compraCuotas.concepto}
            onChange={(e) => set({ concepto: e.target.value })}
            maxLength={180}
            className={`${inputClass} mt-2`}
            placeholder="Ej.: iPhone, sofá, curso online…"
          />
        </label>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-300">
            ¿Qué importe conoces?
          </legend>
          <div
            role="radiogroup"
            className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950/60 p-1"
          >
            {[
              { value: 'total', label: 'El total' },
              { value: 'cuota', label: 'Cada cuota' },
            ].map((option) => {
              const active = (option.value === 'cuota') === porCuota
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => set({ modoImporte: option.value })}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {porCuota ? (
            <MoneyInput
              id="installment-each"
              label="Importe de cada cuota *"
              value={compraCuotas.montoCuota}
              onChange={(montoCuota) => set({ montoCuota })}
              placeholder="49,99"
              hint="El total se calcula solo."
            />
          ) : (
            <MoneyInput
              id="installment-total"
              label="Importe total *"
              value={compraCuotas.montoTotal}
              onChange={(montoTotal) => set({ montoTotal })}
              placeholder="599,00"
              hint={
                tienePagadas
                  ? 'Las cuotas ya pagadas se mantienen; el resto se reparte entre las pendientes.'
                  : 'Se reparte a partes iguales, cuadrando los céntimos.'
              }
            />
          )}

          <div>
            <label
              htmlFor="installment-count"
              className="block text-sm font-medium text-slate-300"
            >
              Número de cuotas *
            </label>
            <input
              id="installment-count"
              type="number"
              inputMode="numeric"
              min="1"
              max={MAX_INSTALLMENTS}
              value={compraCuotas.cuotasTotales}
              onChange={(e) => set({ cuotasTotales: e.target.value })}
              className={`${inputClass} mt-2`}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PLAZOS_RAPIDOS.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => set({ cuotasTotales: String(num) })}
                  className={`rounded-full px-2.5 py-1 text-xs transition ${
                    plazo === num
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-sm font-medium text-slate-300">
            Fecha de la primera cuota *
            <FinanceDatePicker
              value={compraCuotas.fechaInicio}
              onChange={(e) => set({ fechaInicio: e.target.value })}
              className={`${inputClass} mt-2`}
              type="date"
            />
          </label>

          <label className="block text-sm font-medium text-slate-300">
            Cada cuánto se paga
            <FinanceSelect
              value={compraCuotas.frecuenciaPago}
              onChange={(e) => set({ frecuenciaPago: e.target.value })}
              className={`${inputClass} mt-2`}
            >
              {FRECUENCIAS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </FinanceSelect>
          </label>

          {!editing && (
            <label className="block text-sm font-medium text-slate-300">
              Cuotas que ya has pagado
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max={compraCuotas.cuotasTotales}
                value={compraCuotas.cuotasPagadas}
                onChange={(e) => set({ cuotasPagadas: e.target.value })}
                className={`${inputClass} mt-2`}
                placeholder="0"
              />
              <span className="mt-1 block text-xs font-normal leading-relaxed text-slate-400">
                Si la compra empezó antes de usar la app. Se marcan como pagadas
                sin crear gastos ni tocar tus saldos. Si prefieres que cuenten
                como gastos, deja 0 y regístralas una a una.
              </span>
            </label>
          )}

          <MoneyInput
            id="installment-cash-price"
            label="Precio al contado (opcional)"
            value={compraCuotas.precioContado}
            onChange={(value) => set({ precioContado: value })}
            placeholder="Ej.: 549,00"
            hint="Para saber cuánto te cuesta financiarlo."
          />

          <label className="block text-sm font-medium text-slate-300">
            Categoría
            <CategorySelect
              direction="expense"
              value={compraCuotas.categoria}
              onChange={(e) => set({ categoria: e.target.value })}
              className={`${inputClass} mt-2`}
            >
              {categoriasConfiguracion.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </CategorySelect>
          </label>

          <label className="block text-sm font-medium text-slate-300">
            Método de pago
            <FinanceSelect
              value={compraCuotas.metodo}
              onChange={(e) => set({ metodo: e.target.value })}
              className={`${inputClass} mt-2`}
            >
              <option value="Tarjeta">Tarjeta</option>
              <option value="Domiciliación">Domiciliación</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Bizum">Bizum</option>
              <option value="Efectivo">Efectivo</option>
              <option value="PayPal">PayPal</option>
            </FinanceSelect>
          </label>
        </div>

        <div className="rounded-xl border border-white/[0.06] bg-slate-950/40">
          <button
            type="button"
            onClick={() => setMostrarAvanzado(!avanzadoAbierto)}
            aria-expanded={avanzadoAbierto}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-300"
          >
            Primera o última cuota con otro importe
            <ChevronDown
              className={`finance-chevron h-4 w-4 ${avanzadoAbierto ? 'rotate-180' : ''}`}
            />
          </button>
          <Collapsible
            open={avanzadoAbierto}
            className="grid grid-cols-1 gap-4 border-t border-white/[0.06] p-4 md:grid-cols-2"
          >
            <MoneyInput
              id="installment-first"
              label="Primera cuota"
              value={compraCuotas.montoPrimeraCuota}
              onChange={(value) => set({ montoPrimeraCuota: value })}
              placeholder="Igual que las demás"
              hint="Por ejemplo, una entrada más alta."
            />
            <MoneyInput
              id="installment-last"
              label="Última cuota"
              value={compraCuotas.montoUltimaCuota}
              onChange={(value) => set({ montoUltimaCuota: value })}
              placeholder="Igual que las demás"
              hint="Por ejemplo, el ajuste final de céntimos."
            />
          </Collapsible>
        </div>

        <label className="block text-sm font-medium text-slate-300">
          Notas (opcional)
          <textarea
            rows={2}
            value={compraCuotas.notas || ''}
            onChange={(e) => set({ notas: e.target.value })}
            className={`${inputClass} mt-2`}
            placeholder="Ej.: financiado con la tienda, sin intereses…"
          />
        </label>

        <CalendarioPrevio
          draft={draft}
          frecuencia={compraCuotas.frecuenciaPago}
          precioContado={
            Number.isFinite(precioContado) && precioContado > 0
              ? precioContado
              : null
          }
        />

        <div className="flex items-center justify-end gap-3 border-t border-white/[0.06] pt-4">
          <button
            type="button"
            onClick={cerrar}
            className="rounded-lg bg-slate-800 px-5 py-2.5 font-medium text-slate-300 transition hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardandoCompraCuotas || Boolean(draft.error)}
            aria-busy={guardandoCompraCuotas}
            className="flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-2.5 font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-emerald-400"
          >
            <Save className="h-4 w-4" />
            {guardandoCompraCuotas
              ? 'Guardando…'
              : editing
                ? 'Guardar cambios'
                : 'Crear compra a cuotas'}
          </button>
        </div>
      </form>
    </div>
  )
}
