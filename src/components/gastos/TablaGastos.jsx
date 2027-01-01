import { usePeriodDirection } from '@/hooks/usePeriodDirection'
import { MovementsScreenSkeleton } from '@/components/ui/Skeleton'
import { scheduleWithUndo } from '@/lib/undo'
import { collapseRow, highlightRow } from '@/lib/collapse'
import { notifyError, notifySuccess, notifyFailure } from '@/lib/feedback'
import { apiFetch, getGastos } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { learnMerchantCategoryFromEdit } from '@/lib/merchant-rule-learning'
import { parsePeople, splitExpense } from '@/lib/shared-expense'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import ExpenseFormDialog from '@/components/gastos/ExpenseFormDialog'
import MultiExpenseReviewDialog from '@/components/gastos/MultiExpenseReviewDialog'
import ExpensePeriodHeader from '@/components/gastos/ExpensePeriodHeader'
import ExpenseCategoryFilters from '@/components/gastos/ExpenseCategoryFilters'
import ExpenseList from '@/components/gastos/ExpenseList'
import ExpenseTagTotals from '@/components/gastos/ExpenseTagTotals'
import { extractHashtags, joinConceptAndTags, totalsByTag } from '@/lib/tags'
import { useMovementsExport } from '@/hooks/useMovementsExport'
import { useState, useMemo, useEffect, useCallback } from 'react'
import { monthKeyFromDate } from '@/lib/finance-core'
import {
  periodRange,
  shiftPeriod,
  inRange,
  describeChange,
  groupExpensesByDay,
  categoriesBySpend,
} from '@/lib/expense-periods'
import { calculateExpenseSummary } from '@/lib/expense-analytics'
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog'
import { useDialogFocus } from '@/lib/useDialogFocus'
import { filterByCategory, uniqueCategoryNames } from '@/lib/category-utils'
import { DEFAULT_EXPENSE_CATEGORIES } from '@/lib/category-catalog'
import { consumeCreate } from '@/lib/pending-create'
import { takePageDraft } from '@/lib/page-drafts'
import { AlertCircle } from 'lucide-react'

export default function TablaGastos() {
  const confirm = useConfirmationDialog()
  const { exporting, exportStatus, exportMovements, clearExportStatus } =
    useMovementsExport('expense')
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
  // Escape cierra el formulario (el foco no se gestiona aquí, igual que antes).
  useDialogFocus(formOpen, closeExpenseForm)
  // Varios gastos sacados de una frase o del dictado, para revisarlos juntos.
  const [multiEntries, setMultiEntries] = useState(null)
  const [multiSaving, setMultiSaving] = useState(false)
  const [multiError, setMultiError] = useState('')
  const closeMulti = useCallback(() => {
    setMultiEntries(null)
    setMultiError('')
  }, [])
  useDialogFocus(multiEntries !== null && !multiSaving, closeMulti)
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
  const periodDirection = usePeriodDirection(periodType, periodAnchor)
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
    // «¿Me lo puedo permitir?» puede dejar preparado el importe y el concepto.
    const borrador = takePageDraft('expense')
    setEditingGastoId(null)
    setNuevoGasto({
      concepto: borrador?.concepto || '',
      monto: borrador?.monto || '',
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
    const evento = 'finanzas:open-new-expense'
    const handleQuickCreate = () => {
      if (consumeCreate(evento)) abrirNuevoGasto()
    }
    // Recoge también un pedido hecho antes de que esta pantalla se montara.
    handleQuickCreate()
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
      concepto: joinConceptAndTags(gasto.concepto, gasto.etiquetas),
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
    // «Cena #viaje-madrid» se guarda como concepto «Cena» y etiqueta «viaje-madrid».
    const { text: conceptoLimpio, tags: etiquetas } = extractHashtags(
      nuevoGasto.concepto,
    )
    if (
      !conceptoLimpio ||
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

    // Gasto compartido: tu parte es el gasto; la de los demás, «Me deben».
    const personas = editingGastoId ? [] : parsePeople(nuevoGasto.compartidoCon)
    const reparto = personas.length
      ? splitExpense(Math.round(amount * 100), personas)
      : null
    if (personas.length && !reparto) {
      setFormError('El importe es demasiado pequeño para repartirlo.')
      notifyError()
      return
    }
    const claveGasto = nuevoGasto.idempotencyKey || crypto.randomUUID()
    const { compartidoCon, ...camposGasto } = nuevoGasto

    try {
      setSaving(true)
      setFormError('')
      if (!nuevoGasto.idempotencyKey && !editingGastoId)
        setNuevoGasto((current) => ({ ...current, idempotencyKey: claveGasto }))
      const response = await apiFetch('/api/gastos', {
        method: editingGastoId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingGastoId
            ? { id: editingGastoId }
            : {
                idempotencyKey: claveGasto,
              }),
          ...camposGasto,
          concepto: conceptoLimpio,
          etiquetas,
          monto: reparto ? reparto.mineCents / 100 : amount,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar el gasto.')

      if (editingGastoId) {
        const previous = (gastosQuery.data || []).find(
          (item) => item.id === editingGastoId,
        )
        // Aprende en segundo plano: no retrasa ni bloquea el guardado.
        void learnMerchantCategoryFromEdit({
          supabase,
          merchant: nuevoGasto.concepto,
          previousCategory: previous?.categoria,
          nextCategory: nuevoGasto.categoria,
        })
      }

      queryClient.setQueryData(transactionQueryKeys.expenses, (current = []) =>
        editingGastoId
          ? current.map((item) => (item.id === editingGastoId ? result : item))
          : [result, ...current.filter((item) => item.id !== result.id)],
      )
      if (reparto) {
        // Cada clave sale de la del gasto: reintentar no duplica nada.
        const pendientes = []
        for (const [index, share] of reparto.shares.entries()) {
          try {
            const debtResponse = await apiFetch('/api/deudas', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                direction: 'receivable',
                personName: share.person,
                description: `Su parte de «${conceptoLimpio}»`,
                amount: share.cents / 100,
                accountId: nuevoGasto.cuentaId,
                occurredOn: nuevoGasto.fecha,
                idempotencyKey: `${claveGasto}-p${index + 1}`,
              }),
            })
            if (!debtResponse.ok) pendientes.push(share.person)
          } catch {
            pendientes.push(share.person)
          }
        }
        queryClient.invalidateQueries({ queryKey: ['debts'] })
        if (pendientes.length) {
          throw new Error(
            `El gasto se guardó, pero no se pudo apuntar lo que te debe ${pendientes.join(', ')}. Pulsa Guardar otra vez para reintentarlo.`,
          )
        }
      }
      if (result.fecha) {
        setPeriodType('mes')
        setPeriodAnchor(String(result.fecha).slice(0, 10))
      }
      notifySuccess(
        editingGastoId
          ? 'Gasto actualizado'
          : reparto
            ? 'Gasto compartido registrado'
            : 'Gasto registrado',
      )
      highlightRow('expense-' + result.id, 'expense')
      setFormOpen(false)
      setEditingGastoId(null)
      setFormError('')
    } catch (err) {
      notifyError()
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
    if (!approved) return false

    setFormError('')
    await collapseRow('expense-' + gasto.id)
    // Se quita ya de la lista; se anula en el servidor si no se deshace.
    let position = -1
    queryClient.setQueryData(transactionQueryKeys.expenses, (current = []) => {
      position = current.findIndex((item) => item.id === gasto.id)
      return current.filter((item) => item.id !== gasto.id)
    })
    const restore = () =>
      queryClient.setQueryData(
        transactionQueryKeys.expenses,
        (current = []) => {
          if (current.some((item) => item.id === gasto.id)) return current
          const next = [...current]
          next.splice(position < 0 ? next.length : position, 0, gasto)
          return next
        },
      )
    scheduleWithUndo({
      message: 'Gasto anulado',
      undo: restore,
      commit: async () => {
        const response = await apiFetch('/api/gastos', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: gasto.id }),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok)
          throw new Error(result.error || 'No se pudo anular el gasto.')
        // Por si la lista se recargó mientras se podía deshacer.
        queryClient.setQueryData(
          transactionQueryKeys.expenses,
          (current = []) => current.filter((item) => item.id !== gasto.id),
        )
      },
      onError: (err) => {
        restore()
        notifyFailure(err.message || 'No se pudo anular el gasto.')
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
        if (busqueda.startsWith('#')) {
          // «#viaje» busca por etiqueta.
          const tag = busqueda.slice(1)
          if (!(gasto.etiquetas || []).some((item) => item.startsWith(tag)))
            return false
        } else if (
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

  const totalesEtiquetas = useMemo(
    () => totalsByTag(gastosDelPeriodo),
    [gastosDelPeriodo],
  )
  const etiquetaActiva = busqueda.startsWith('#') ? busqueda.slice(1) : ''

  const { total: totalPeriodo, resumenCategorias } = useMemo(
    () => calculateExpenseSummary(gastosDelPeriodo),
    [gastosDelPeriodo],
  )
  const { total: totalListado } = useMemo(
    () => calculateExpenseSummary(gastosFiltrados),
    [gastosFiltrados],
  )
  // La cabecera sigue a la categoría elegida y la compara con esa misma
  // categoría en el periodo anterior.
  const gastosCabecera = useMemo(
    () => filterByCategory(gastosDelPeriodo, filtroCategoria),
    [gastosDelPeriodo, filtroCategoria],
  )
  const totalCabecera = useMemo(
    () => calculateExpenseSummary(gastosCabecera).total,
    [gastosCabecera],
  )
  const totalAnteriorCabecera = useMemo(
    () =>
      calculateExpenseSummary(
        filterByCategory(gastosPeriodoAnterior, filtroCategoria),
      ).total,
    [gastosPeriodoAnterior, filtroCategoria],
  )
  const variacion = describeChange(totalCabecera, totalAnteriorCabecera)
  const grupos = useMemo(
    () => groupExpensesByDay(gastosFiltrados, today),
    [gastosFiltrados, today],
  )

  const cambiarTipoPeriodo = (type) => {
    setPeriodType(type)
    setPeriodAnchor(today)
  }

  // Exportar el periodo y los filtros visibles (informe de Excel o CSV).
  const exportar = (format) => exportMovements(gastosFiltrados, range, format)

  // ========== ESTADOS DE CARGA ==========
  if (loading) {
    return <MovementsScreenSkeleton label="Cargando tus gastos…" />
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

  const abrirVariosGastos = (entries) => {
    const today = new Date().toLocaleDateString('sv-SE', {
      timeZone: 'Europe/Madrid',
    })
    setMultiEntries(
      entries.map((entry) => ({
        key: crypto.randomUUID(),
        concepto: entry.concepto || '',
        monto: entry.monto
          ? Number(entry.monto).toFixed(2).replace('.', ',')
          : '',
        fecha: entry.fecha || nuevoGasto.fecha || today,
        categoria: entry.categoria || nuevoGasto.categoria || categorias[0],
        cuentaId: entry.cuentaId || nuevoGasto.cuentaId || '',
        metodo: entry.metodo || nuevoGasto.metodo || 'Tarjeta',
        error: '',
      })),
    )
    setMultiError('')
    setFormOpen(false)
  }

  const guardarVariosGastos = async () => {
    const pending = multiEntries || []
    const checked = pending.map((entry) => {
      const amount = Number(String(entry.monto).replace(',', '.'))
      const account = cuentasUsuario.find(
        (item) => String(item.id) === String(entry.cuentaId),
      )
      let problem = ''
      const { text: concepto, tags: etiquetas } = extractHashtags(
        entry.concepto,
      )
      if (!concepto) problem = 'Falta el concepto.'
      else if (!Number.isFinite(amount) || amount <= 0)
        problem = 'El importe debe ser positivo.'
      else if (!entry.fecha) problem = 'Falta la fecha.'
      else if (!account || account.isActive === false)
        problem = 'Elige la cuenta de la que salió el dinero.'
      return { ...entry, amount, concepto, etiquetas, error: problem }
    })
    if (checked.some((entry) => entry.error)) {
      setMultiEntries(checked)
      setMultiError('Revisa los gastos marcados en rojo.')
      notifyError()
      return
    }
    setMultiSaving(true)
    setMultiError('')
    const saved = []
    const failed = []
    for (const entry of checked) {
      try {
        const response = await apiFetch('/api/gastos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idempotencyKey: entry.key,
            concepto: entry.concepto,
            etiquetas: entry.etiquetas,
            monto: entry.amount,
            fecha: entry.fecha,
            categoria: entry.categoria,
            cuentaId: entry.cuentaId,
            metodo: entry.metodo,
          }),
        })
        const result = await response.json()
        if (!response.ok)
          throw new Error(result.error || 'No se pudo guardar este gasto.')
        saved.push(result)
      } catch (err) {
        failed.push({ ...entry, error: err.message || 'No se pudo guardar.' })
      }
    }
    if (saved.length) {
      queryClient.setQueryData(
        transactionQueryKeys.expenses,
        (current = []) => [...saved, ...current],
      )
      const latest = saved[0]?.fecha
      if (latest) {
        setPeriodType('mes')
        setPeriodAnchor(String(latest).slice(0, 10))
      }
      saved.forEach((item) => highlightRow('expense-' + item.id, 'expense'))
      notifySuccess(
        saved.length === 1
          ? 'Gasto registrado'
          : `${saved.length} gastos registrados`,
      )
    }
    setMultiSaving(false)
    if (failed.length) {
      // El mismo idempotencyKey evita duplicar si se reintenta.
      setMultiEntries(failed)
      setMultiError(
        saved.length
          ? `Se guardaron ${saved.length}. Estos no se pudieron guardar.`
          : 'No se pudo guardar ninguno. Revisa la conexión y prueba otra vez.',
      )
      notifyError()
    } else {
      closeMulti()
    }
  }

  const cerrarFormulario = () => {
    setFormOpen(false)
    setEditingGastoId(null)
  }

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

      <ExpensePeriodHeader
        periodType={periodType}
        periodAnchor={periodAnchor}
        setPeriodAnchor={setPeriodAnchor}
        cambiarTipoPeriodo={cambiarTipoPeriodo}
        today={today}
        isCurrentPeriod={isCurrentPeriod}
        busquedaAbierta={busquedaAbierta}
        setBusquedaAbierta={setBusquedaAbierta}
        filtroBusqueda={filtroBusqueda}
        setFiltroBusqueda={setFiltroBusqueda}
        totalPeriodo={totalCabecera}
        movimientos={gastosCabecera.length}
        variacion={variacion}
        categoria={filtroCategoria}
      />

      {formOpen && (
        <ExpenseFormDialog
          nuevoGasto={nuevoGasto}
          setNuevoGasto={setNuevoGasto}
          editingGastoId={editingGastoId}
          saving={saving}
          formError={formError}
          categorias={categorias}
          cuentasUsuario={cuentasUsuario}
          cuentasLoading={cuentasLoading}
          cuentasError={cuentasError}
          cargarCuentasUsuario={cargarCuentasUsuario}
          guardarGasto={guardarGasto}
          onAnular={
            editingGastoId
              ? async () => {
                  const gasto = gastosMensuales.find(
                    (item) => item.id === editingGastoId,
                  )
                  if (gasto && (await eliminarGasto(gasto))) cerrarFormulario()
                }
              : undefined
          }
          onClose={cerrarFormulario}
          onCancel={() => {
            cerrarFormulario()
            setFormError('')
          }}
          onApplyMany={abrirVariosGastos}
        />
      )}

      {multiEntries && (
        <MultiExpenseReviewDialog
          entries={multiEntries}
          setEntries={setMultiEntries}
          categorias={categorias}
          cuentasUsuario={cuentasUsuario}
          saving={multiSaving}
          error={multiError}
          onSave={guardarVariosGastos}
          onClose={closeMulti}
        />
      )}

      <ExpenseCategoryFilters
        categoriasDelPeriodo={categoriasDelPeriodo}
        filtroCategoria={filtroCategoria}
        setFiltroCategoria={setFiltroCategoria}
        resumenCategorias={resumenCategorias}
        totalPeriodo={totalPeriodo}
      />

      <ExpenseTagTotals
        totals={totalesEtiquetas}
        activeTag={etiquetaActiva}
        onSelect={(tag) => {
          setFiltroBusqueda(tag ? '#' + tag : '')
          setBusquedaAbierta(Boolean(tag))
        }}
      />

      <div
        key={periodType + periodAnchor}
        className={'finance-page--' + periodDirection}
      >
        <ExpenseList
          filtroMetodo={filtroMetodo}
          setFiltroMetodo={setFiltroMetodo}
          exportar={exportar}
          exporting={exporting}
          exportStatus={exportStatus}
          clearExportStatus={clearExportStatus}
          gastosFiltrados={gastosFiltrados}
          grupos={grupos}
          focusedExpense={focusedExpense}
          saving={saving}
          editarGasto={editarGasto}
          anularGasto={eliminarGasto}
          filtroCategoria={filtroCategoria}
          busqueda={busqueda}
          totalListado={totalListado}
        />
      </div>
    </div>
  )
}
