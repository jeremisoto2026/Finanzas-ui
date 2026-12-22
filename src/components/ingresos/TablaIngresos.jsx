import { usePeriodDirection } from '@/hooks/usePeriodDirection'
import { MovementsScreenSkeleton } from '@/components/ui/Skeleton'
import { scheduleWithUndo } from '@/lib/undo'
import { collapseRow, highlightRow } from '@/lib/collapse'
import { notifyError, notifySuccess, notifyFailure } from '@/lib/feedback'
import { apiFetch, getIngresos } from '@/lib/api'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import IncomeFormDialog from '@/components/ingresos/IncomeFormDialog'
import DebtRepaymentSuggestion from '@/components/ingresos/DebtRepaymentSuggestion'
import { findRepaymentDebt, repaymentProblem } from '@/lib/debt-repayment'
import IncomePeriodHeader from '@/components/ingresos/IncomePeriodHeader'
import IncomeCategoryBreakdown from '@/components/ingresos/IncomeCategoryBreakdown'
import IncomeList from '@/components/ingresos/IncomeList'
import { useMovementsExport } from '@/hooks/useMovementsExport'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { filterByCategory, uniqueCategoryNames } from '@/lib/category-utils'
import { useState, useMemo, useEffect, useCallback } from 'react'
import { localDateInputValue, sumMoney, sumMoneyBy } from '@/lib/finance-core'
import {
  periodRange,
  shiftPeriod,
  inRange,
  describeChange,
  groupExpensesByDay,
  categoriesBySpend,
} from '@/lib/expense-periods'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { useDialogFocus } from '@/lib/useDialogFocus'
import { consumeCreate } from '@/lib/pending-create'
import { AlertCircle } from 'lucide-react'

export default function TablaIngresos() {
  const confirm = useConfirmationDialog()
  const { exporting, exportStatus, exportMovements, clearExportStatus } =
    useMovementsExport('income')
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
  // Si el concepto nombra a alguien que te debe dinero, se propone restarlo.
  const [asRepayment, setAsRepayment] = useState(false)
  const deudasQuery = useQuery({
    queryKey: ['debts', 'for-income-form'],
    queryFn: async () => {
      const response = await apiFetch('/api/deudas', { cache: 'no-store' })
      if (!response.ok) return []
      const data = await response.json()
      return Array.isArray(data) ? data : []
    },
    enabled: formOpen,
    staleTime: 60_000,
  })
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
  const periodDirection = usePeriodDirection(periodType, periodAnchor)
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
    const evento = 'finanzas:open-new-income'
    const handleQuickCreate = () => {
      if (consumeCreate(evento)) abrirNuevoIngreso()
    }
    // Recoge también un pedido hecho antes de que esta pantalla se montara.
    handleQuickCreate()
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

  const deudaDevuelta = useMemo(
    () =>
      editingIngresoId
        ? null
        : findRepaymentDebt(nuevoIngreso.concepto, deudasQuery.data),
    [editingIngresoId, nuevoIngreso.concepto, deudasQuery.data],
  )
  useEffect(() => {
    if (!deudaDevuelta || !formOpen) setAsRepayment(false)
  }, [deudaDevuelta, formOpen])

  // Una devolución se guarda como cobro de la deuda: crea el ingreso y baja lo
  // pendiente en una sola operación, sin apuntar el dinero dos veces.
  const guardarDevolucion = async (amount) => {
    const debt = deudaDevuelta
    const problem = repaymentProblem(amount, debt)
    if (problem || !nuevoIngreso.fecha) {
      setFormError(
        problem === 'exceeds'
          ? `${debt.personName} te debe menos de lo que has escrito. Ajusta el importe o desmarca «Restarlo de lo que te debe».`
          : problem || 'Completa un importe positivo y la fecha.',
      )
      notifyError()
      return
    }
    const cuenta = cuentasUsuario.find(
      (account) => account.id === nuevoIngreso.cuentaId,
    )
    if (!cuenta || cuenta.isActive === false) {
      setFormError('Selecciona una cuenta activa donde recibiste el dinero.')
      notifyError()
      return
    }
    try {
      setSaving(true)
      setFormError('')
      const response = await apiFetch('/api/deudas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'settle',
          id: debt.id,
          accountId: nuevoIngreso.cuentaId,
          amount,
          occurredOn: nuevoIngreso.fecha,
          idempotencyKey: nuevoIngreso.idempotencyKey || crypto.randomUUID(),
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo registrar la devolución.')
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: transactionQueryKeys.incomes,
        }),
        queryClient.invalidateQueries({ queryKey: ['debts'] }),
      ])
      setPeriodType('mes')
      setPeriodAnchor(String(nuevoIngreso.fecha).slice(0, 10))
      notifySuccess(
        result.debt?.status === 'settled'
          ? `${debt.personName} ya no te debe nada`
          : 'Devolución registrada',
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
      setAsRepayment(false)
      setFormOpen(false)
    } catch (err) {
      notifyError()
      setFormError(err.message || 'No se pudo registrar la devolución.')
    } finally {
      setSaving(false)
    }
  }

  const guardarIngreso = async (event) => {
    event.preventDefault()
    const amount = Number(nuevoIngreso.monto)
    if (asRepayment && deudaDevuelta && !editingIngresoId) {
      await guardarDevolucion(amount)
      return
    }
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
      highlightRow('income-' + result.id, 'income')
      notifySuccess(
        editingIngresoId ? 'Ingreso actualizado' : 'Ingreso registrado',
      )
      setEditingIngresoId(null)
      setFormOpen(false)
    } catch (err) {
      notifyError()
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
    if (!approved) return false

    setFormError('')
    await collapseRow('income-' + ingreso.id)
    // Se quita ya de la lista; se anula en el servidor si no se deshace.
    let position = -1
    queryClient.setQueryData(transactionQueryKeys.incomes, (current = []) => {
      position = current.findIndex((item) => item.id === ingreso.id)
      return current.filter((item) => item.id !== ingreso.id)
    })
    const restore = () =>
      queryClient.setQueryData(transactionQueryKeys.incomes, (current = []) => {
        if (current.some((item) => item.id === ingreso.id)) return current
        const next = [...current]
        next.splice(position < 0 ? next.length : position, 0, ingreso)
        return next
      })
    scheduleWithUndo({
      message: 'Ingreso anulado',
      undo: restore,
      commit: async () => {
        const response = await apiFetch('/api/ingresos', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: ingreso.id }),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok)
          throw new Error(result.error || 'No se pudo anular el ingreso.')
        // Por si la lista se recargó mientras se podía deshacer.
        queryClient.setQueryData(transactionQueryKeys.incomes, (current = []) =>
          current.filter((item) => item.id !== ingreso.id),
        )
      },
      onError: (err) => {
        restore()
        notifyFailure(err.message || 'No se pudo anular el ingreso.')
      },
    })
    return true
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
  // La cabecera sigue a la categoría elegida: «Nómina» muestra solo lo cobrado
  // por nómina y lo compara con la nómina del periodo anterior.
  const ingresosCabecera = useMemo(
    () => filterByCategory(ingresosDelPeriodo, filtroCategoria),
    [ingresosDelPeriodo, filtroCategoria],
  )
  const totalCabecera = useMemo(
    () => sumMoney(ingresosCabecera, (ingreso) => ingreso.monto || 0),
    [ingresosCabecera],
  )
  const totalAnteriorCabecera = useMemo(
    () =>
      sumMoney(
        filterByCategory(ingresosPeriodoAnterior, filtroCategoria),
        (ingreso) => ingreso.monto || 0,
      ),
    [ingresosPeriodoAnterior, filtroCategoria],
  )
  const variacion = describeChange(totalCabecera, totalAnteriorCabecera)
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

  // Exportar el periodo y los filtros visibles (informe de Excel o CSV).
  const exportar = (format) => exportMovements(ingresosFiltrados, range, format)

  // ========== ESTADOS DE CARGA Y ERROR ==========
  if (loading) {
    return <MovementsScreenSkeleton label="Cargando tus ingresos…" />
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

      <IncomePeriodHeader
        periodType={periodType}
        cambiarTipoPeriodo={cambiarTipoPeriodo}
        busquedaAbierta={busquedaAbierta}
        setBusquedaAbierta={setBusquedaAbierta}
        filtroBusqueda={filtroBusqueda}
        setFiltroBusqueda={setFiltroBusqueda}
        periodAnchor={periodAnchor}
        setPeriodAnchor={setPeriodAnchor}
        today={today}
        isCurrentPeriod={isCurrentPeriod}
        totalPeriodo={totalCabecera}
        variacion={variacion}
        ingresosDelPeriodo={ingresosCabecera}
        categoria={filtroCategoria}
      />

      <IncomeFormDialog
        formOpen={formOpen}
        formDialogRef={formDialogRef}
        setFormOpen={setFormOpen}
        saving={saving}
        setEditingIngresoId={setEditingIngresoId}
        guardarIngreso={guardarIngreso}
        onAnular={
          editingIngresoId
            ? async () => {
                const ingreso = ingresosMensuales.find(
                  (item) => item.id === editingIngresoId,
                )
                if (ingreso && (await eliminarIngreso(ingreso))) {
                  setFormOpen(false)
                  setEditingIngresoId(null)
                }
              }
            : undefined
        }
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
        repaymentSlot={
          <DebtRepaymentSuggestion
            debt={deudaDevuelta}
            amount={nuevoIngreso.monto}
            accepted={asRepayment}
            onToggle={setAsRepayment}
          />
        }
      />

      <IncomeCategoryBreakdown
        categoriasDelPeriodo={categoriasDelPeriodo}
        filtroCategoria={filtroCategoria}
        setFiltroCategoria={setFiltroCategoria}
        resumenCategorias={resumenCategorias}
        totalPeriodo={totalPeriodo}
      />

      <div
        key={periodType + periodAnchor}
        className={'finance-page--' + periodDirection}
      >
        <IncomeList
          filtroMetodo={filtroMetodo}
          setFiltroMetodo={setFiltroMetodo}
          metodosDisponibles={metodosDisponibles}
          exportar={exportar}
          ingresosFiltrados={ingresosFiltrados}
          exporting={exporting}
          exportStatus={exportStatus}
          clearExportStatus={clearExportStatus}
          grupos={grupos}
          saving={saving}
          editarIngreso={editarIngreso}
          anularIngreso={eliminarIngreso}
        />
      </div>
    </div>
  )
}
