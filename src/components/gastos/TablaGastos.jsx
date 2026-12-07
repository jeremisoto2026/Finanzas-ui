import { apiFetch, getGastos } from '@/lib/api'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import QuickEntryBox from '@/components/gastos/QuickEntryBox'
import { useState, useMemo, useEffect, useCallback } from 'react'
import { monthKeyFromDate } from '@/lib/finance-core'
import {
  PERIOD_TYPES,
  periodRange,
  shiftPeriod,
  inRange,
  periodLabel,
  previousPeriodName,
  percentChange,
  groupExpensesByDay,
  categoriesBySpend,
} from '@/lib/expense-periods'
import { calculateExpenseSummary } from '@/lib/expense-analytics'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { useDialogFocus } from '@/lib/useDialogFocus'
import { uniqueCategoryNames } from '@/lib/category-utils'
import { DEFAULT_EXPENSE_CATEGORIES } from '@/lib/category-catalog'
import {
  Download,
  AlertCircle,
  Receipt,
  Plus,
  Save,
  X,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Fuel,
  Coffee,
  Tv,
  HeartPulse,
  Shirt,
  House,
  Laptop,
  Smartphone,
  Utensils,
  GraduationCap,
  PawPrint,
} from 'lucide-react'

const PERIOD_NAMES = { semana: 'Semana', mes: 'Mes', ano: 'Año' }

const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  useGrouping: 'always',
  currency: 'EUR',
})
const formatEuros = (value) => euroFormatter.format(Number(value || 0))

const CATEGORY_ICONS = [
  [/aliment|supermerc|compra/i, ShoppingBag],
  [/restaur|comida fuera|bar/i, Utensils],
  [/transport|gasolin|combust|coche|moto/i, Fuel],
  [/ocio|caf|entreten/i, Coffee],
  [/suscrip|stream/i, Tv],
  [/salud|farmac|higiene/i, HeartPulse],
  [/ropa|calzado|vestim/i, Shirt],
  [/hogar|vivienda|alquiler|suministro/i, House],
  [/tecnolog|electr/i, Laptop],
  [/telef|m[oó]vil/i, Smartphone],
  [/educa|formaci/i, GraduationCap],
  [/mascota/i, PawPrint],
]

function categoryIcon(name) {
  const match = CATEGORY_ICONS.find(([pattern]) =>
    pattern.test(String(name || '')),
  )
  return match ? match[1] : Receipt
}

export default function TablaGastos() {
  const confirm = useConfirmationDialog()
  // Movimientos de gasto contabilizados procedentes del libro mayor.
  const queryClient = useQueryClient()
  const gastosQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const gastosMensuales = Array.isArray(gastosQuery.data)
    ? gastosQuery.data
    : EMPTY_MOVEMENTS
  const [categoriasDisponibles, setCategoriasDisponibles] = useState(
    DEFAULT_EXPENSE_CATEGORIES,
  )
  const [cuentasUsuario, setCuentasUsuario] = useState([])
  const [cuentasLoading, setCuentasLoading] = useState(true)
  const [cuentasError, setCuentasError] = useState('')
  const loading = gastosQuery.isPending
  const error = gastosQuery.error?.message || null
  const [formOpen, setFormOpen] = useState(false)
  const closeExpenseForm = useCallback(() => setFormOpen(false), [])
  const formDialogRef = useDialogFocus(formOpen, closeExpenseForm)
  const [editingGastoId, setEditingGastoId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [focusedExpense, setFocusedExpense] = useState(null)
  const [nuevoGasto, setNuevoGasto] = useState({
    concepto: '',
    monto: '',
    fecha: new Date().toISOString().slice(0, 10),
    categoria: 'Otros',
    cuentaId: '',
    metodo: 'Tarjeta',
  })

  // Estados de filtros
  const [periodType, setPeriodType] = useState('mes')
  const [periodAnchor, setPeriodAnchor] = useState(() =>
    new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }),
  )
  const [filtroBusqueda, setFiltroBusqueda] = useState('')
  const [busquedaAbierta, setBusquedaAbierta] = useState(false)
  const [filtroMetodo, setFiltroMetodo] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')

  useEffect(() => {
    if (!Array.isArray(gastosQuery.data)) return
    setCategoriasDisponibles((current) =>
      uniqueCategoryNames([
        ...current,
        ...gastosQuery.data.map((gasto) => gasto.categoria),
      ]),
    )
  }, [gastosQuery.data])
  useEffect(() => {
    let cancelled = false
    apiFetch('/api/gastos?resource=categories', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok)
          throw new Error('No se pudieron cargar las categorías.')
        return response.json()
      })
      .then((data) => {
        if (!cancelled && Array.isArray(data)) setCategoriasDisponibles(data)
      })
      .catch((loadError) =>
        console.error('No se pudieron cargar las categorías:', loadError),
      )
    return () => {
      cancelled = true
    }
  }, [])

  const cargarCuentasUsuario = useCallback(async () => {
    setCuentasLoading(true)
    setCuentasError('')
    try {
      const response = await apiFetch('/api/cuentas', { cache: 'no-store' })
      if (!response.ok) throw new Error('No se pudieron cargar tus cuentas.')
      const data = await response.json()
      if (!Array.isArray(data))
        throw new Error('La lista de cuentas recibida no es válida.')
      setCuentasUsuario(data)
    } catch (loadError) {
      console.error(
        'No se pudieron cargar las cuentas para registrar gastos:',
        loadError,
      )
      setCuentasUsuario([])
      setCuentasError(
        loadError?.message || 'No se pudieron cargar tus cuentas.',
      )
    } finally {
      setCuentasLoading(false)
    }
  }, [])

  useEffect(() => {
    void cargarCuentasUsuario()
  }, [cargarCuentasUsuario])

  const abrirNuevoGasto = useCallback(() => {
    setEditingGastoId(null)
    setNuevoGasto({
      concepto: '',
      monto: '',
      fecha: new Date().toLocaleDateString('sv-SE', {
        timeZone: 'Europe/Madrid',
      }),
      categoria:
        categoriasDisponibles.find(
          (category) => category.toLowerCase() === 'alimentación',
        ) ||
        categoriasDisponibles[0] ||
        'Otros',
      cuentaId: '',
      metodo: 'Tarjeta',
      idempotencyKey: crypto.randomUUID(),
    })
    setFormError('')
    setFormOpen(true)
  }, [categoriasDisponibles])

  useEffect(() => {
    const handleQuickCreate = () => abrirNuevoGasto()
    window.addEventListener('finanzas:open-new-expense', handleQuickCreate)
    return () =>
      window.removeEventListener('finanzas:open-new-expense', handleQuickCreate)
  }, [abrirNuevoGasto])
  useEffect(() => {
    const applyFocus = (detail = {}) => {
      setFocusedExpense({
        merchant: String(detail.merchant || '')
          .trim()
          .toLocaleLowerCase('es'),
        amountCents: Number(detail.amountCents || 0),
      })
      window.__finanzasPendingExpenseFocus = null
    }
    const handleFocusExpense = (event) => applyFocus(event.detail || {})
    window.addEventListener('finanzas:focus-expense', handleFocusExpense)
    if (window.__finanzasPendingExpenseFocus)
      applyFocus(window.__finanzasPendingExpenseFocus)
    return () =>
      window.removeEventListener('finanzas:focus-expense', handleFocusExpense)
  }, [])

  useEffect(() => {
    if (
      !focusedExpense?.merchant ||
      !focusedExpense.amountCents ||
      !gastosMensuales.length
    )
      return
    const match = gastosMensuales.find((expense) => {
      const merchant = String(expense.concepto || '')
        .trim()
        .toLocaleLowerCase('es')
      const amount = Math.round(Number(expense.monto || 0) * 100)
      return (
        merchant === focusedExpense.merchant &&
        amount === focusedExpense.amountCents
      )
    })
    if (!match) return
    const month = monthKeyFromDate(match.fecha)
    if (month) {
      setPeriodType('mes')
      setPeriodAnchor(month + '-01')
    }
    window.setTimeout(() => {
      const row = document.querySelector('[data-finanzas-expense-focus="true"]')
      row?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 180)
  }, [focusedExpense, gastosMensuales])

  const editarGasto = (gasto) => {
    setEditingGastoId(gasto.id)
    setNuevoGasto({
      concepto: gasto.concepto || '',
      monto: String(gasto.monto ?? ''),
      fecha: String(gasto.fecha || '').slice(0, 10),
      categoria: gasto.categoria || 'Otros',
      cuentaId: gasto.cuentaId || '',
      metodo: gasto.metodo || 'Tarjeta',
    })
    setFormError('')
    setFormOpen(true)
  }

  const guardarGasto = async (event) => {
    event.preventDefault()
    const amount = Number(nuevoGasto.monto)
    if (
      !nuevoGasto.concepto.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !nuevoGasto.fecha
    ) {
      setFormError('Completa el concepto, un importe positivo y la fecha.')
      return
    }
    const cuentaSeleccionada = cuentasUsuario.find(
      (account) => String(account.id) === String(nuevoGasto.cuentaId),
    )
    // Al editar, el servidor valida que la cuenta pertenezca al usuario y siga activa.
    // No bloqueamos por una carrera de carga de la lista local si el movimiento ya
    // conserva un cuentaId válido; en altas nuevas sí exigimos una cuenta cargada y activa.
    if (
      !nuevoGasto.cuentaId ||
      (!editingGastoId &&
        (!cuentaSeleccionada || cuentaSeleccionada.isActive === false))
    ) {
      setFormError('Selecciona una cuenta activa desde la que salió el dinero.')
      return
    }

    try {
      setSaving(true)
      setFormError('')
      const response = await apiFetch('/api/gastos', {
        method: editingGastoId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingGastoId
            ? { id: editingGastoId }
            : {
                idempotencyKey:
                  nuevoGasto.idempotencyKey || crypto.randomUUID(),
              }),
          ...nuevoGasto,
          monto: amount,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar el gasto.')

      queryClient.setQueryData(transactionQueryKeys.expenses, (current = []) =>
        editingGastoId
          ? current.map((item) => (item.id === editingGastoId ? result : item))
          : [result, ...current],
      )
      if (result.fecha) {
        setPeriodType('mes')
        setPeriodAnchor(String(result.fecha).slice(0, 10))
      }
      setFormOpen(false)
      setEditingGastoId(null)
      setFormError('')
    } catch (err) {
      setFormError(err.message || 'No se pudo guardar el gasto.')
    } finally {
      setSaving(false)
    }
  }

  const eliminarGasto = async (gasto) => {
    const amountLabel = new Intl.NumberFormat('es-ES', {
      style: 'currency',
      useGrouping: 'always',
      currency: 'EUR',
    }).format(gasto.monto)
    const approved = await confirm({
      title: '¿Anular este gasto?',
      description: `«${gasto.concepto}» · ${amountLabel}. Se retirará del saldo y de los totales, pero permanecerá en el historial con estado anulado.`,
      confirmLabel: 'Anular gasto',
    })
    if (!approved) return

    try {
      setSaving(true)
      setFormError('')
      const response = await apiFetch('/api/gastos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: gasto.id }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo anular el gasto.')
      queryClient.setQueryData(transactionQueryKeys.expenses, (current = []) =>
        current.filter((item) => item.id !== gasto.id),
      )
    } catch (err) {
      setFormError(err.message || 'No se pudo anular el gasto.')
    } finally {
      setSaving(false)
    }
  }

  const today = new Date().toLocaleDateString('sv-SE', {
    timeZone: 'Europe/Madrid',
  })
  const range = useMemo(
    () => periodRange(periodType, periodAnchor),
    [periodType, periodAnchor],
  )
  const previousRange = useMemo(
    () => periodRange(periodType, shiftPeriod(periodType, periodAnchor, -1)),
    [periodType, periodAnchor],
  )
  const isCurrentPeriod = range?.start === periodRange(periodType, today)?.start
  const busqueda = filtroBusqueda.trim().toLocaleLowerCase('es')

  // El histórico de gastos sale únicamente del libro mayor (movimientos contabilizados).
  // Pagos fijos y cuotas son compromisos/estados; no se convierten en cargos de caja.
  const gastosDelPeriodo = useMemo(
    () =>
      gastosMensuales.filter(
        (gasto) =>
          inRange(gasto.fecha, range) &&
          (!filtroMetodo || gasto.metodo === filtroMetodo),
      ),
    [gastosMensuales, range, filtroMetodo],
  )

  const gastosPeriodoAnterior = useMemo(
    () =>
      gastosMensuales.filter(
        (gasto) =>
          inRange(gasto.fecha, previousRange) &&
          (!filtroMetodo || gasto.metodo === filtroMetodo),
      ),
    [gastosMensuales, previousRange, filtroMetodo],
  )

  const categorias = useMemo(
    () =>
      uniqueCategoryNames([
        ...categoriasDisponibles,
        ...gastosMensuales.map((gasto) => gasto.categoria),
        nuevoGasto.categoria,
      ]),
    [categoriasDisponibles, gastosMensuales, nuevoGasto.categoria],
  )

  const categoriasDelPeriodo = useMemo(
    () => categoriesBySpend(gastosDelPeriodo),
    [gastosDelPeriodo],
  )

  const gastosFiltrados = useMemo(
    () =>
      gastosDelPeriodo.filter((gasto) => {
        const categoria =
          String(gasto.categoria || '').trim() || 'Sin categoría'
        if (filtroCategoria && categoria !== filtroCategoria) return false
        if (
          busqueda &&
          !String(gasto.concepto || '')
            .toLocaleLowerCase('es')
            .includes(busqueda)
        )
          return false
        return true
      }),
    [gastosDelPeriodo, filtroCategoria, busqueda],
  )

  const { total: totalPeriodo, resumenCategorias } = useMemo(
    () => calculateExpenseSummary(gastosDelPeriodo),
    [gastosDelPeriodo],
  )
  const { total: totalListado } = useMemo(
    () => calculateExpenseSummary(gastosFiltrados),
    [gastosFiltrados],
  )
  const totalAnterior = useMemo(
    () => calculateExpenseSummary(gastosPeriodoAnterior).total,
    [gastosPeriodoAnterior],
  )
  const variacion = percentChange(totalPeriodo, totalAnterior)
  const grupos = useMemo(
    () => groupExpensesByDay(gastosFiltrados, today),
    [gastosFiltrados, today],
  )

  const cambiarTipoPeriodo = (type) => {
    setPeriodType(type)
    setPeriodAnchor(today)
  }

  // Exportar CSV del periodo y los filtros visibles.
  const exportarCSV = () => {
    const headers = [
      'Fecha',
      'Concepto',
      'Método',
      'Categoría',
      'Cuenta',
      'Monto',
      'Origen',
      'Progreso',
    ]
    const filas = gastosFiltrados.map((g) =>
      [
        g.fecha,
        g.concepto,
        g.metodo,
        g.categoria,
        g.cuenta,
        g.monto,
        g.origen || 'normal',
        g.infoProgreso || '',
      ].join(','),
    )

    const csv = [headers.join(','), ...filas].join('\n')

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `gastos_${range?.start || 'todos'}_${range?.end || ''}.csv`
    link.click()

    setTimeout(() => URL.revokeObjectURL(url), 100)
  }

  // ========== ESTADOS DE CARGA ==========
  if (loading) {
    return (
      <div
        role="status"
        className="mx-auto w-full max-w-3xl animate-pulse space-y-4 pt-2"
      >
        <div className="h-11 rounded-xl bg-slate-900" />
        <div className="h-24 rounded-2xl bg-slate-900" />
        <div className="h-64 rounded-2xl bg-slate-900" />
        <span className="sr-only">Cargando tus gastos…</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-rose-400/20 bg-rose-500/[0.06] p-6">
        <div className="mb-3 flex items-center gap-3">
          <AlertCircle className="h-6 w-6 text-rose-300" />
          <h2 className="text-lg font-semibold text-slate-100">
            No se pudieron cargar tus gastos
          </h2>
        </div>
        <p className="mb-4 text-sm text-slate-300">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-950"
        >
          Reintentar
        </button>
      </div>
    )
  }

  const chipClass = (active) =>
    'min-h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs transition-colors ' +
    (active
      ? 'bg-slate-100 font-semibold text-slate-950'
      : 'border border-white/10 font-medium text-slate-300 hover:bg-slate-800')

  // ========== RENDER ==========
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 pb-10">
      {formError && !formOpen && (
        <p
          role="alert"
          className="rounded-xl border border-rose-800/50 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
        >
          {formError}
        </p>
      )}

      <div className="flex items-center gap-2">
        <div
          role="tablist"
          aria-label="Periodo"
          className="grid flex-1 grid-cols-3 rounded-xl bg-slate-900 p-1"
        >
          {PERIOD_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={periodType === type}
              onClick={() => cambiarTipoPeriodo(type)}
              className={
                'min-h-10 rounded-[9px] text-[13px] font-semibold transition-colors ' +
                (periodType === type
                  ? 'bg-slate-700 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200')
              }
            >
              {PERIOD_NAMES[type]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setBusquedaAbierta((open) => !open)}
          aria-expanded={busquedaAbierta}
          aria-label="Buscar gasto"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition hover:bg-slate-800"
        >
          <Search className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={abrirNuevoGasto}
          aria-label="Nuevo gasto"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-emerald-950 transition hover:bg-emerald-300"
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} />
        </button>
      </div>

      {busquedaAbierta && (
        <label className="relative block">
          <span className="sr-only">Buscar por concepto</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            type="search"
            value={filtroBusqueda}
            onChange={(event) => setFiltroBusqueda(event.target.value)}
            placeholder="Buscar por concepto o comercio"
            className="min-h-11 w-full rounded-xl border border-white/10 bg-slate-950 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-emerald-400"
          />
        </label>
      )}

      <section aria-label="Resumen del periodo">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-slate-400">
            Gastado · {periodLabel(periodType, periodAnchor, today)}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setPeriodAnchor(shiftPeriod(periodType, periodAnchor, -1))
              }
              aria-label="Periodo anterior"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={isCurrentPeriod}
              onClick={() =>
                setPeriodAnchor(shiftPeriod(periodType, periodAnchor, 1))
              }
              aria-label="Periodo siguiente"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100 disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
        <p className="mt-1 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-slate-100">
          {formatEuros(totalPeriodo)}
        </p>
        <p className="mt-2 text-[13px] text-slate-400">
          {variacion === null ? (
            gastosDelPeriodo.length +
            (gastosDelPeriodo.length === 1 ? ' movimiento' : ' movimientos')
          ) : (
            <>
              <span
                className={
                  variacion <= 0 ? 'text-emerald-400' : 'text-rose-300'
                }
              >
                {variacion <= 0 ? '▼' : '▲'} {Math.abs(variacion)} %
              </span>{' '}
              respecto {previousPeriodName(periodType)}
            </>
          )}
        </p>
      </section>

      {formOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setFormOpen(false)
              setEditingGastoId(null)
            }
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
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">
                  Libro de gastos
                </p>
                <h2
                  id="expense-dialog-title"
                  className="mt-1 text-xl font-semibold text-white"
                >
                  {editingGastoId ? 'Editar gasto' : 'Registrar gasto'}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  El movimiento se reflejará en el saldo de la cuenta
                  seleccionada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false)
                  setEditingGastoId(null)
                }}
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
              />
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-300 md:col-span-2">
                Concepto
                <input
                  required
                  value={nuevoGasto.concepto}
                  onChange={(e) =>
                    setNuevoGasto({ ...nuevoGasto, concepto: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  placeholder="Ej. Compra de comida"
                />
              </label>
              <label className="text-sm font-medium text-slate-300">
                Importe (€)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={nuevoGasto.monto}
                  onChange={(e) =>
                    setNuevoGasto({ ...nuevoGasto, monto: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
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
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  type="date"
                />
              </label>
              <label className="text-sm font-medium text-slate-300">
                Categoría
                <FinanceSelect
                  value={nuevoGasto.categoria}
                  onChange={(e) =>
                    setNuevoGasto({ ...nuevoGasto, categoria: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                >
                  {categorias.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </FinanceSelect>
              </label>
              <label className="text-sm font-medium text-slate-300">
                ¿De qué cuenta salió el dinero?
                <FinanceSelect
                  required
                  value={nuevoGasto.cuentaId}
                  onChange={(e) =>
                    setNuevoGasto({ ...nuevoGasto, cuentaId: e.target.value })
                  }
                  disabled={
                    cuentasLoading ||
                    (!editingGastoId &&
                      !cuentasUsuario.some(
                        (account) => account.isActive !== false,
                      )) ||
                    (Boolean(editingGastoId) && cuentasUsuario.length === 0)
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
                        account.id === nuevoGasto.cuentaId,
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
                  El importe se descontará del saldo de esta cuenta.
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
                Método de pago
                <FinanceSelect
                  value={nuevoGasto.metodo}
                  onChange={(e) =>
                    setNuevoGasto({ ...nuevoGasto, metodo: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option>Tarjeta</option>
                  <option>Transferencia</option>
                  <option>Bizum</option>
                  <option>Efectivo</option>
                </FinanceSelect>
              </label>
            </div>
            {formError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-rose-800/50 bg-rose-950/30 px-3 py-2.5 text-sm text-rose-200"
              >
                {formError}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-800 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false)
                  setEditingGastoId(null)
                  setFormError('')
                }}
                className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? 'Guardando…'
                  : editingGastoId
                    ? 'Guardar cambios'
                    : 'Registrar gasto'}
              </button>
            </div>
          </form>
        </div>
      )}

      {categoriasDelPeriodo.length > 0 && (
        <div
          className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0"
          role="group"
          aria-label="Filtrar por categoría"
        >
          <button
            type="button"
            aria-pressed={!filtroCategoria}
            onClick={() => setFiltroCategoria('')}
            className={chipClass(!filtroCategoria)}
          >
            Todas
          </button>
          {categoriasDelPeriodo.map((categoria) => (
            <button
              key={categoria}
              type="button"
              aria-pressed={filtroCategoria === categoria}
              onClick={() =>
                setFiltroCategoria(
                  filtroCategoria === categoria ? '' : categoria,
                )
              }
              className={chipClass(filtroCategoria === categoria)}
            >
              {categoria}
            </button>
          ))}
        </div>
      )}

      {!filtroCategoria && resumenCategorias.length > 1 && (
        <section
          aria-label="En qué se va tu dinero"
          className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4"
        >
          <h2 className="mb-3 text-sm font-semibold text-slate-100">
            En qué se va tu dinero
          </h2>
          <div className="space-y-3">
            {resumenCategorias.map((item) => {
              const porcentaje =
                totalPeriodo > 0
                  ? Math.round((item.importe / totalPeriodo) * 100)
                  : 0
              return (
                <div key={item.categoria} className="min-w-0">
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="truncate font-medium text-slate-200">
                      {item.categoria}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">
                      {formatEuros(item.importe)} · {porcentaje} %
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-400"
                      style={{ width: porcentaje + '%' }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* HISTORIAL DE GASTOS */}
      <section aria-label="Todos los gastos" className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-100">Movimientos</h2>
          <div className="flex items-center gap-1">
            <label className="relative">
              <span className="sr-only">Método de pago</span>
              <FinanceSelect
                value={filtroMetodo}
                onChange={(e) => setFiltroMetodo(e.target.value)}
                className="min-h-9 rounded-lg border border-white/10 bg-slate-900 px-2.5 text-xs text-slate-300 outline-none"
              >
                <option value="">Todos los métodos</option>
                <option value="Tarjeta">Tarjeta</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Bizum">Bizum</option>
                <option value="App">App</option>
                <option value="Efectivo">Efectivo</option>
              </FinanceSelect>
            </label>
            <button
              type="button"
              onClick={exportarCSV}
              disabled={!gastosFiltrados.length}
              aria-label="Exportar movimientos"
              title="Exportar movimientos"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100 disabled:opacity-30"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>

        {gastosFiltrados.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-white/[0.06] bg-slate-900 px-5 py-12 text-center">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-slate-400">
              <Receipt className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-200">
              No hay gastos en este periodo
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Cambia el periodo o los filtros, o registra un nuevo gasto.
            </p>
          </div>
        ) : (
          <div role="list" aria-label="Movimientos de gastos">
            {grupos.map((grupo) => (
              <div key={grupo.key} role="presentation">
                <p className="mb-0.5 mt-5 flex justify-between text-xs font-semibold text-slate-400">
                  <span>{grupo.label}</span>
                  <span className="tabular-nums">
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
                  const CategoryIcon = categoryIcon(gasto.categoria)
                  return (
                    <article
                      role="listitem"
                      key={gasto.id}
                      data-finanzas-expense-focus={focused ? 'true' : undefined}
                      className={`flex min-w-0 items-center gap-3 py-3 ${index > 0 ? 'border-t border-white/[0.06]' : ''} ${focused ? '-mx-2 rounded-xl bg-emerald-500/10 px-2 ring-1 ring-inset ring-emerald-400/50' : ''}`}
                    >
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => editarGasto(gasto)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-60"
                        title="Editar gasto"
                        aria-label={`Editar gasto ${gasto.concepto || ''}`}
                      >
                        <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-slate-800 text-slate-300">
                          <CategoryIcon
                            className="h-[17px] w-[17px]"
                            strokeWidth={1.8}
                          />
                        </span>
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
                          </span>
                        </span>
                        <strong className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-slate-100">
                          −{formatEuros(gasto.monto)}
                        </strong>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => eliminarGasto(gasto)}
                        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
                        title="Anular gasto"
                        aria-label={`Anular gasto ${gasto.concepto || ''}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </article>
                  )
                })}
              </div>
            ))}
            {(filtroCategoria || busqueda) && (
              <p className="mt-4 flex justify-between border-t border-white/[0.06] pt-3 text-xs text-slate-400">
                <span>Total del listado</span>
                <span className="font-semibold tabular-nums text-slate-200">
                  −{formatEuros(totalListado)}
                </span>
              </p>
            )}
          </div>
        )}
        <p className="mt-5 text-[11px] leading-5 text-slate-400">
          Solo se muestran cargos contabilizados en tus cuentas. Las cuotas y
          vencimientos pendientes no aparecen como gastos.
        </p>
      </section>
    </div>
  )
}
