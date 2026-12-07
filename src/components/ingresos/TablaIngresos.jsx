import { apiFetch, getIngresos } from '@/lib/api'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import IncomeFormDialog from '@/components/ingresos/IncomeFormDialog'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { uniqueCategoryNames } from '@/lib/category-utils'
import { useState, useMemo, useEffect, useCallback } from 'react'
import { localDateInputValue, sumMoney, sumMoneyBy } from '@/lib/finance-core'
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
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { useDialogFocus } from '@/lib/useDialogFocus'
import {
  Download,
  AlertCircle,
  Wallet,
  Plus,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  Briefcase,
  Smartphone,
  Store,
  TrendingUp,
  RotateCcw,
  Gift,
  House,
} from 'lucide-react'

const PERIOD_NAMES = { semana: 'Semana', mes: 'Mes', ano: 'Año' }

const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  useGrouping: 'always',
  currency: 'EUR',
})
const formatEuros = (value) => euroFormatter.format(Number(value || 0))

const CATEGORY_ICONS = [
  [/n[oó]mina|salario|sueldo|pensi/i, Briefcase],
  [/bizum/i, Smartphone],
  [/venta|negocio|freelance|aut[oó]nom/i, Store],
  [/inversi|inter[eé]s|dividend/i, TrendingUp],
  [/reembols|devoluci/i, RotateCcw],
  [/regalo/i, Gift],
  [/alquiler/i, House],
]

function categoryIcon(name) {
  const match = CATEGORY_ICONS.find(([pattern]) =>
    pattern.test(String(name || '')),
  )
  return match ? match[1] : Wallet
}

export default function TablaIngresos() {
  const confirm = useConfirmationDialog()
  // Estados para los ingresos registrados en Supabase
  const queryClient = useQueryClient()
  const ingresosQuery = useQuery({
    queryKey: transactionQueryKeys.incomes,
    queryFn: ({ signal }) => getIngresos({ signal }),
  })
  const ingresosMensuales = Array.isArray(ingresosQuery.data)
    ? ingresosQuery.data
    : EMPTY_MOVEMENTS
  const [categoriasCatalogo, setCategoriasCatalogo] = useState(
    DEFAULT_INCOME_CATEGORIES,
  )
  const [cuentasUsuario, setCuentasUsuario] = useState([])
  const [cuentasLoading, setCuentasLoading] = useState(true)
  const [cuentasError, setCuentasError] = useState('')
  const loading = ingresosQuery.isPending
  const error = ingresosQuery.error?.message || null
  const [formOpen, setFormOpen] = useState(false)
  const closeIncomeForm = useCallback(() => setFormOpen(false), [])
  const formDialogRef = useDialogFocus(formOpen, closeIncomeForm)
  const [editingIngresoId, setEditingIngresoId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [nuevoIngreso, setNuevoIngreso] = useState({
    concepto: '',
    monto: '',
    fecha: localDateInputValue(),
    categoria: 'Nómina',
    cuentaId: '',
    metodo: 'Transferencia',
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

  // La consulta compartida evita duplicar peticiones entre la tabla y el dashboard.

  useEffect(() => {
    let active = true
    apiFetch('/api/ingresos?resource=categories', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok)
          throw new Error('No se pudieron cargar las categorías de ingresos.')
        return response.json()
      })
      .then((data) => {
        if (active && Array.isArray(data))
          setCategoriasCatalogo(
            uniqueCategoryNames([...DEFAULT_INCOME_CATEGORIES, ...data]),
          )
      })
      .catch((loadError) =>
        console.error(
          'No se pudieron cargar las categorías de ingresos:',
          loadError,
        ),
      )
    return () => {
      active = false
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
        'No se pudieron cargar las cuentas para registrar ingresos:',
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

  const abrirNuevoIngreso = () => {
    setEditingIngresoId(null)
    setNuevoIngreso({
      concepto: '',
      monto: '',
      fecha: localDateInputValue(),
      categoria: 'Nómina',
      cuentaId: '',
      metodo: 'Transferencia',
      idempotencyKey: crypto.randomUUID(),
    })
    setFormError('')
    setFormOpen(true)
  }

  useEffect(() => {
    const handleQuickCreate = () => abrirNuevoIngreso()
    window.addEventListener('finanzas:open-new-income', handleQuickCreate)
    return () =>
      window.removeEventListener('finanzas:open-new-income', handleQuickCreate)
  }, [])

  const editarIngreso = (ingreso) => {
    setEditingIngresoId(ingreso.id)
    setNuevoIngreso({
      concepto: ingreso.concepto || '',
      monto: String(ingreso.monto ?? ''),
      fecha: String(ingreso.fecha || '').slice(0, 10),
      categoria: ingreso.categoria || 'Otros',
      cuentaId: ingreso.cuentaId || '',
      metodo: ingreso.metodo || 'Transferencia',
    })
    setFormError('')
    setFormOpen(true)
  }

  const guardarIngreso = async (event) => {
    event.preventDefault()
    const amount = Number(nuevoIngreso.monto)
    if (
      !nuevoIngreso.concepto.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !nuevoIngreso.fecha
    ) {
      setFormError('Completa el concepto, un importe positivo y la fecha.')
      return
    }
    const cuentaSeleccionada = cuentasUsuario.find(
      (account) => account.id === nuevoIngreso.cuentaId,
    )
    if (
      !cuentaSeleccionada ||
      (!editingIngresoId && cuentaSeleccionada.isActive === false)
    ) {
      setFormError('Selecciona una cuenta activa donde recibiste el dinero.')
      return
    }

    try {
      setSaving(true)
      setFormError('')
      const response = await apiFetch('/api/ingresos', {
        method: editingIngresoId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingIngresoId
            ? { id: editingIngresoId }
            : {
                idempotencyKey:
                  nuevoIngreso.idempotencyKey || crypto.randomUUID(),
              }),
          ...nuevoIngreso,
          monto: amount,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar el ingreso.')

      queryClient.setQueryData(transactionQueryKeys.incomes, (current = []) =>
        editingIngresoId
          ? current.map((item) =>
              item.id === editingIngresoId ? result : item,
            )
          : [result, ...current],
      )
      setPeriodType('mes')
      setPeriodAnchor(
        String(result.fecha || '').slice(0, 10) || localDateInputValue(),
      )
      setNuevoIngreso({
        concepto: '',
        monto: '',
        fecha: localDateInputValue(),
        categoria: 'Nómina',
        cuentaId: '',
        metodo: 'Transferencia',
        idempotencyKey: crypto.randomUUID(),
      })
      setEditingIngresoId(null)
      setFormOpen(false)
    } catch (err) {
      setFormError(err.message || 'No se pudo guardar el ingreso.')
    } finally {
      setSaving(false)
    }
  }

  const eliminarIngreso = async (ingreso) => {
    const amountLabel = new Intl.NumberFormat('es-ES', {
      style: 'currency',
      useGrouping: 'always',
      currency: 'EUR',
    }).format(ingreso.monto)
    const approved = await confirm({
      title: '¿Anular este ingreso?',
      description: `«${ingreso.concepto}» · ${amountLabel}. Se retirará del saldo y de los totales, pero permanecerá en el historial con estado anulado.`,
      confirmLabel: 'Anular ingreso',
    })
    if (!approved) return

    try {
      setSaving(true)
      setFormError('')
      const response = await apiFetch('/api/ingresos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ingreso.id }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo anular el ingreso.')
      queryClient.setQueryData(transactionQueryKeys.incomes, (current = []) =>
        current.filter((item) => item.id !== ingreso.id),
      )
    } catch (err) {
      setFormError(err.message || 'No se pudo anular el ingreso.')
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

  // El formulario comparte el catálogo del usuario y conserva categorías históricas.
  const categoriasDisponibles = useMemo(
    () =>
      uniqueCategoryNames([
        ...categoriasCatalogo,
        ...ingresosMensuales.map((ingreso) => ingreso.categoria),
      ]),
    [categoriasCatalogo, ingresosMensuales],
  )

  const metodosDisponibles = useMemo(
    () =>
      Array.from(
        new Set(
          ingresosMensuales.map((ingreso) => ingreso.metodo).filter(Boolean),
        ),
      ).sort(),
    [ingresosMensuales],
  )

  // Solo ingresos contabilizados en el libro mayor; las previsiones no alteran saldos.
  const ingresosDelPeriodo = useMemo(
    () =>
      ingresosMensuales.filter(
        (ingreso) =>
          inRange(ingreso.fecha, range) &&
          (!filtroMetodo || ingreso.metodo === filtroMetodo),
      ),
    [ingresosMensuales, range, filtroMetodo],
  )

  const ingresosPeriodoAnterior = useMemo(
    () =>
      ingresosMensuales.filter(
        (ingreso) =>
          inRange(ingreso.fecha, previousRange) &&
          (!filtroMetodo || ingreso.metodo === filtroMetodo),
      ),
    [ingresosMensuales, previousRange, filtroMetodo],
  )

  const categoriasDelPeriodo = useMemo(
    () => categoriesBySpend(ingresosDelPeriodo),
    [ingresosDelPeriodo],
  )

  const ingresosFiltrados = useMemo(
    () =>
      ingresosDelPeriodo.filter((ingreso) => {
        const categoria =
          String(ingreso.categoria || '').trim() || 'Sin categoría'
        if (filtroCategoria && categoria !== filtroCategoria) return false
        if (
          busqueda &&
          !String(ingreso.concepto || '')
            .toLocaleLowerCase('es')
            .includes(busqueda)
        )
          return false
        return true
      }),
    [ingresosDelPeriodo, filtroCategoria, busqueda],
  )

  const totalPeriodo = useMemo(
    () => sumMoney(ingresosDelPeriodo, (ingreso) => ingreso.monto || 0),
    [ingresosDelPeriodo],
  )
  const totalAnterior = useMemo(
    () => sumMoney(ingresosPeriodoAnterior, (ingreso) => ingreso.monto || 0),
    [ingresosPeriodoAnterior],
  )
  const variacion = percentChange(totalPeriodo, totalAnterior)
  const grupos = useMemo(
    () => groupExpensesByDay(ingresosFiltrados, today),
    [ingresosFiltrados, today],
  )

  const resumenCategorias = useMemo(() => {
    const totals = sumMoneyBy(
      ingresosDelPeriodo,
      (ingreso) => String(ingreso.categoria || '').trim() || 'Sin categoría',
      (ingreso) => ingreso.monto || 0,
    )
    return Object.entries(totals)
      .map(([categoria, importe]) => ({ categoria, importe }))
      .sort((a, b) => b.importe - a.importe)
      .slice(0, 4)
  }, [ingresosDelPeriodo])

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
    ]
    const filas = ingresosFiltrados.map((i) =>
      [i.fecha, i.concepto, i.metodo, i.categoria, i.cuenta, i.monto].join(','),
    )
    const csv = [headers.join(','), ...filas].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ingresos_${range?.start || 'todos'}_${range?.end || ''}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 100)
  }

  // ========== ESTADOS DE CARGA Y ERROR ==========
  if (loading) {
    return (
      <div
        role="status"
        className="mx-auto w-full max-w-3xl animate-pulse space-y-4 pt-2"
      >
        <div className="h-11 rounded-xl bg-slate-900" />
        <div className="h-24 rounded-2xl bg-slate-900" />
        <div className="h-64 rounded-2xl bg-slate-900" />
        <span className="sr-only">Cargando tus ingresos…</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto mt-10 max-w-2xl rounded-2xl border border-rose-400/20 bg-rose-500/[0.06] p-6">
        <div className="mb-3 flex items-center gap-3">
          <AlertCircle className="h-6 w-6 text-rose-300" />
          <h2 className="text-lg font-semibold text-slate-100">
            No se pudieron cargar tus ingresos
          </h2>
        </div>
        <p className="mb-2 text-sm text-slate-300">{error}</p>
        <p className="mb-4 text-sm text-slate-400">
          No se muestran importes hasta recuperar los datos reales. Comprueba la
          conexión y vuelve a intentarlo.
        </p>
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
          aria-label="Buscar ingreso"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-slate-900 text-slate-300 transition hover:bg-slate-800"
        >
          <Search className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={abrirNuevoIngreso}
          aria-label="Nuevo ingreso"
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
            placeholder="Buscar por concepto o pagador"
            className="min-h-11 w-full rounded-xl border border-white/10 bg-slate-950 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-emerald-400"
          />
        </label>
      )}

      <section aria-label="Resumen del periodo">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-slate-400">
            Recibido · {periodLabel(periodType, periodAnchor, today)}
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
        <p className="mt-1 text-[2.25rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-emerald-400">
          +{formatEuros(totalPeriodo)}
        </p>
        <p className="mt-2 text-[13px] text-slate-400">
          {variacion === null ? (
            ingresosDelPeriodo.length +
            (ingresosDelPeriodo.length === 1 ? ' ingreso' : ' ingresos')
          ) : (
            <>
              <span
                className={
                  variacion >= 0 ? 'text-emerald-400' : 'text-rose-300'
                }
              >
                {variacion >= 0 ? '▲' : '▼'} {Math.abs(variacion)} %
              </span>{' '}
              respecto {previousPeriodName(periodType)}
            </>
          )}
        </p>
      </section>

      <IncomeFormDialog
        formOpen={formOpen}
        formDialogRef={formDialogRef}
        setFormOpen={setFormOpen}
        saving={saving}
        setEditingIngresoId={setEditingIngresoId}
        guardarIngreso={guardarIngreso}
        editingIngresoId={editingIngresoId}
        nuevoIngreso={nuevoIngreso}
        setNuevoIngreso={setNuevoIngreso}
        categoriasDisponibles={categoriasDisponibles}
        cuentasLoading={cuentasLoading}
        cuentasUsuario={cuentasUsuario}
        cuentasError={cuentasError}
        cargarCuentasUsuario={cargarCuentasUsuario}
        formError={formError}
        setFormError={setFormError}
      />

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
          aria-label="De dónde viene tu dinero"
          className="rounded-2xl border border-white/[0.06] bg-slate-900 p-4"
        >
          <h2 className="mb-3 text-sm font-semibold text-slate-100">
            De dónde viene tu dinero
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

      <section aria-label="Todos los ingresos" className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-100">Movimientos</h2>
          <div className="flex items-center gap-1">
            <label className="relative">
              <span className="sr-only">Método de recepción</span>
              <FinanceSelect
                value={filtroMetodo}
                onChange={(e) => setFiltroMetodo(e.target.value)}
                className="min-h-9 rounded-lg border border-white/10 bg-slate-900 px-2.5 text-xs text-slate-300 outline-none"
              >
                <option value="">Todos los métodos</option>
                {metodosDisponibles.map((metodo) => (
                  <option key={metodo} value={metodo}>
                    {metodo}
                  </option>
                ))}
              </FinanceSelect>
            </label>
            <button
              type="button"
              onClick={exportarCSV}
              disabled={!ingresosFiltrados.length}
              aria-label="Exportar movimientos"
              title="Exportar movimientos"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-900 hover:text-slate-100 disabled:opacity-30"
            >
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>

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
                  <span className="tabular-nums">
                    +{formatEuros(grupo.total)}
                  </span>
                </p>
                {grupo.items.map((ingreso, index) => {
                  const cuentaNombre = String(ingreso.cuenta || '').trim()
                  const CategoryIcon = categoryIcon(ingreso.categoria)
                  return (
                    <article
                      role="listitem"
                      key={ingreso.id}
                      className={`flex min-w-0 items-center gap-3 py-3 ${index > 0 ? 'border-t border-white/[0.06]' : ''}`}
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
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => eliminarIngreso(ingreso)}
                        className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
                        title="Anular ingreso"
                        aria-label={`Anular ingreso ${ingreso.concepto || ''}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </article>
                  )
                })}
              </div>
            ))}
          </div>
        )}
        <p className="mt-4 text-[11px] text-slate-400">
          Solo se muestran ingresos contabilizados en tus cuentas; las
          previsiones no alteran tus saldos.
        </p>
      </section>
    </div>
  )
}
