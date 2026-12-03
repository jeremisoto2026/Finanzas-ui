import { apiFetch, getIngresos } from '@/lib/api'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { EMPTY_MOVEMENTS, transactionQueryKeys } from '@/lib/transaction-queries'
import IncomeFilters from '@/components/ingresos/IncomeFilters'
import IncomeFormDialog from '@/components/ingresos/IncomeFormDialog'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { calculateIncomeAnalytics } from '@/lib/income-analytics'
import { uniqueCategoryNames } from '@/lib/category-utils'
import { useState, useMemo, useEffect, useCallback } from 'react';
import { localDateInputValue, monthKeyFromDate } from '@/lib/finance-core';
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { useDialogFocus } from '@/lib/useDialogFocus';

// ICONOS LUCIDE REACT para ingresos (paleta verde unificada)
import {
  Download,
  TrendingUp,
  TrendingDown,
  Wallet,
  AlertCircle,
  RefreshCw,
  Shield,
  PieChart,
  Plus,
  Pencil,
  Trash2,
} from 'lucide-react';

const normalizeIncomeCategory = (value) => String(value || '').trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-ES')
const FIXED_INCOME_CATEGORIES = new Set(['sueldo', 'pension', 'alquiler recibido', 'subsidio', 'nomina'])

export default function TablaIngresos() {
  const confirm = useConfirmationDialog();
  // Estados para los ingresos registrados en Supabase
  const queryClient = useQueryClient();
  const ingresosQuery = useQuery({ queryKey: transactionQueryKeys.incomes, queryFn: ({ signal }) => getIngresos({ signal }) });
  const ingresosMensuales = Array.isArray(ingresosQuery.data) ? ingresosQuery.data : EMPTY_MOVEMENTS;
  const [categoriasCatalogo, setCategoriasCatalogo] = useState(DEFAULT_INCOME_CATEGORIES);
  const [cuentasUsuario, setCuentasUsuario] = useState([]);
  const [cuentasLoading, setCuentasLoading] = useState(true);
  const [cuentasError, setCuentasError] = useState('');
  const loading = ingresosQuery.isPending;
  const error = ingresosQuery.error?.message || null;
  const [formOpen, setFormOpen] = useState(false);
  const closeIncomeForm = useCallback(() => setFormOpen(false), []);
  const formDialogRef = useDialogFocus(formOpen, closeIncomeForm);
  const [editingIngresoId, setEditingIngresoId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [nuevoIngreso, setNuevoIngreso] = useState({
    concepto: '',
    monto: '',
    fecha: localDateInputValue(),
    categoria: 'Nómina',
    cuentaId: '',
    metodo: 'Transferencia'
  });

  // Estados de filtros
  const [filtroMes, setFiltroMes] = useState('');
  const [filtroMetodo, setFiltroMetodo] = useState('');
  const [filtroCuenta, setFiltroCuenta] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');

  // La consulta compartida evita duplicar peticiones entre la tabla y el dashboard.

  useEffect(() => {
    let active = true
    apiFetch('/api/ingresos?resource=categories', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error('No se pudieron cargar las categorías de ingresos.')
        return response.json()
      })
      .then((data) => {
        if (active && Array.isArray(data)) setCategoriasCatalogo(uniqueCategoryNames([...DEFAULT_INCOME_CATEGORIES, ...data]))
      })
      .catch((loadError) => console.error('No se pudieron cargar las categorías de ingresos:', loadError))
    return () => { active = false }
  }, [])

  const cargarCuentasUsuario = useCallback(async () => {
    setCuentasLoading(true)
    setCuentasError('')
    try {
      const response = await apiFetch('/api/cuentas', { cache: 'no-store' })
      if (!response.ok) throw new Error('No se pudieron cargar tus cuentas.')
      const data = await response.json()
      if (!Array.isArray(data)) throw new Error('La lista de cuentas recibida no es válida.')
      setCuentasUsuario(data)
    } catch (loadError) {
      console.error('No se pudieron cargar las cuentas para registrar ingresos:', loadError)
      setCuentasUsuario([])
      setCuentasError(loadError?.message || 'No se pudieron cargar tus cuentas.')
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
      concepto: '', monto: '', fecha: localDateInputValue(),
      categoria: 'Nómina', cuentaId: '', metodo: 'Transferencia',
      idempotencyKey: crypto.randomUUID(),
    })
    setFormError('')
    setFormOpen(true)
  }

  useEffect(() => {
    const handleQuickCreate = () => abrirNuevoIngreso()
    window.addEventListener('finanzas:open-new-income', handleQuickCreate)
    return () => window.removeEventListener('finanzas:open-new-income', handleQuickCreate)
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
    if (!nuevoIngreso.concepto.trim() || !Number.isFinite(amount) || amount <= 0 || !nuevoIngreso.fecha) {
      setFormError('Completa el concepto, un importe positivo y la fecha.')
      return
    }
    const cuentaSeleccionada = cuentasUsuario.find((account) => account.id === nuevoIngreso.cuentaId)
    if (!cuentaSeleccionada || (!editingIngresoId && cuentaSeleccionada.isActive === false)) {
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
          ...(editingIngresoId ? { id: editingIngresoId } : { idempotencyKey: nuevoIngreso.idempotencyKey || crypto.randomUUID() }),
          ...nuevoIngreso,
          monto: amount,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar el ingreso.')

      queryClient.setQueryData(transactionQueryKeys.incomes, (current = []) => editingIngresoId
        ? current.map((item) => item.id === editingIngresoId ? result : item)
        : [result, ...current])
      setFiltroMes(result.fecha.slice(0, 7))
      setNuevoIngreso({
        concepto: '', monto: '', fecha: localDateInputValue(),
        categoria: 'Nómina', cuentaId: '', metodo: 'Transferencia',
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
    const amountLabel = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(ingreso.monto)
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
      if (!response.ok) throw new Error(result.error || 'No se pudo anular el ingreso.')
      queryClient.setQueryData(transactionQueryKeys.incomes, (current = []) => current.filter((item) => item.id !== ingreso.id))
    } catch (err) {
      setFormError(err.message || 'No se pudo anular el ingreso.')
    } finally {
      setSaving(false)
    }
  }

  // ========== FUNCIONES PARA DATOS DINÁMICOS ==========

  // 1. Obtener meses únicos de los datos
  const obtenerMesesDisponibles = useMemo(() => {
    const mesesSet = new Set();
    
    ingresosMensuales.forEach(ingreso => {
      if (ingreso.fecha) {
        try {
          const monthKey = monthKeyFromDate(ingreso.fecha);
          if (monthKey) mesesSet.add(monthKey);
        } catch (error) {
          console.error('Error procesando fecha:', ingreso.fecha, error);
        }
      }
    });
    
    // Convertir a array y ordenar descendente (más reciente primero)
    const mesesArray = Array.from(mesesSet);
    return mesesArray.sort((a, b) => b.localeCompare(a));
  }, [ingresosMensuales]);

  // 2. Obtener métodos de recepción únicos
  const metodosRecepcionDisponibles = useMemo(() => {
    const metodosSet = new Set();
    ingresosMensuales.forEach(ingreso => {
      if (ingreso.metodo) metodosSet.add(ingreso.metodo);
    });
    return Array.from(metodosSet).sort();
  }, [ingresosMensuales]);

  // 3. Obtener cuentas únicas
  const cuentasDisponibles = useMemo(() => {
    const cuentasSet = new Set();
    ingresosMensuales.forEach(ingreso => {
      if (ingreso.cuenta) cuentasSet.add(ingreso.cuenta);
    });
    return Array.from(cuentasSet).sort();
  }, [ingresosMensuales]);

  // El formulario y el filtro comparten el catálogo del usuario y conservan categorías históricas.
  const categoriasDisponibles = useMemo(() => uniqueCategoryNames([
    ...categoriasCatalogo,
    ...ingresosMensuales.map((ingreso) => ingreso.categoria),
  ]), [categoriasCatalogo, ingresosMensuales]);

  // 5. Función para formatear mes a texto
  const formatearMesTexto = (mesFormato) => {
    if (!mesFormato) return '';
    const [año, mes] = mesFormato.split('-');
    const fecha = new Date(año, parseInt(mes) - 1);
    return fecha.toLocaleDateString('es-ES', { 
      month: 'long', 
      year: 'numeric' 
    });
  };

  // 6. Obtener mes actual en formato YYYY-MM
  const mesActual = useMemo(() => {
    const ahora = new Date();
    return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  // ========== FILTRADO DE DATOS ==========
  const ingresosFiltrados = useMemo(() => {
    return ingresosMensuales.filter(ingreso => {
      if (ingreso.fecha) {
        const mesIngreso = monthKeyFromDate(ingreso.fecha);
        if (!mesIngreso) return false;
        
        const cumpleMes = !filtroMes || mesIngreso === filtroMes;
        const cumpleMetodo = !filtroMetodo || ingreso.metodo === filtroMetodo;
        const cumpleCuenta = !filtroCuenta || ingreso.cuenta === filtroCuenta;
        const cumpleCategoria = !filtroCategoria || ingreso.categoria === filtroCategoria;
        
        return cumpleMes && cumpleMetodo && cumpleCuenta && cumpleCategoria;
      }
      return false;
    });
  }, [ingresosMensuales, filtroMes, filtroMetodo, filtroCuenta, filtroCategoria]);

  // Los cálculos de análisis se mantienen fuera del componente para facilitar sus pruebas.
  const incomeAnalytics = useMemo(() => calculateIncomeAnalytics({
    filteredIncomes: ingresosFiltrados,
    allIncomes: ingresosMensuales,
    currentMonth: mesActual,
    selectedMonth: filtroMes,
    availableMonths: obtenerMesesDisponibles,
    formatMonth: (monthKey) => {
      const [year, month] = monthKey.split('-')
      return new Date(Number(year), Number(month) - 1).toLocaleDateString('es-ES', {
        month: 'long',
        year: 'numeric',
      })
    },
  }), [ingresosFiltrados, ingresosMensuales, mesActual, filtroMes, obtenerMesesDisponibles])

  const {
    total,
    estadisticasCategorias,
    resumenCategorias,
    analisisTiposIngresos,
    categoriaPrincipal,
    cuentaMasUsada,
    metodoMasComun,
    analisisFrecuencia,
    alertasIngresos,
    sugerenciaCrecimiento,
    metaIngresos,
    proximosIngresos,
    tendenciaMensual,
  } = incomeAnalytics

  const filtrosActivos = [filtroMes, filtroMetodo, filtroCuenta, filtroCategoria].filter(Boolean).length

  // 13. Exportar CSV mejorado (igual que TablaGastos)
  const exportarCSV = () => {
    const headers = ['Fecha', 'Concepto', 'Método', 'Categoría', 'Tipo', 'Cuenta', 'Monto'];
    const filas = ingresosFiltrados.map(i => {
      const tipo = estadisticasCategorias[i.categoria]?.tipo || 'variable';
      return [i.fecha, i.concepto, i.metodo, i.categoria, tipo, i.cuenta, i.monto].join(',');
    });
    
    const csv = [headers.join(','), ...filas].join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ingresos_${filtroMes || 'todos'}_${new Date().toISOString().slice(0,10)}.csv`;
    link.click();
    
    setTimeout(() => URL.revokeObjectURL(url), 100);
  };

  // ========== ESTADOS DE CARGA Y ERROR ==========
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="h-12 w-12 text-emerald-400 animate-spin mx-auto mb-4" />
          <p className="text-slate-400 text-lg">Cargando ingresos desde Supabase...</p>
          <p className="text-slate-400 text-sm mt-2">Conectando con tu base de datos</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 p-6">
        <div className="max-w-2xl mx-auto mt-20">
          <div className="bg-red-900/20 border border-red-800/30 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <AlertCircle className="h-8 w-8 text-red-400" />
              <h2 className="text-xl font-bold text-white">Error al cargar ingresos</h2>
            </div>
            <p className="text-slate-300 mb-4">{error}</p>
            <p className="text-slate-400 text-sm mb-6">
              No se muestran importes hasta recuperar los datos reales. Comprueba la conexión y vuelve a intentarlo.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition"
            >
              Reintentar
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-1 pb-10 sm:px-0">
      {formError && !formOpen && (
        <p role="alert" className="rounded-xl border border-rose-800/50 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">{formError}</p>
      )}

      {/* CABECERA PRINCIPAL, CON LA MISMA JERARQUÍA VISUAL QUE GASTOS */}
      <section className="relative isolate overflow-hidden rounded-[26px] border border-slate-800/90 bg-gradient-to-br from-[#101b2d] via-slate-900 to-[#142b2a] p-5 shadow-2xl shadow-black/20 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-cyan-500/5 blur-3xl" />
        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]" />
              Control de entradas
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Ingresos</h1>
            <p className="mt-1.5 max-w-xl text-sm text-slate-400">Una visión clara de cada entrada de dinero y de cómo se compone.</p>
            <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wider text-slate-400">{filtroMes ? formatearMesTexto(filtroMes) : 'Total histórico filtrado'}</p>
                <p className="text-4xl font-bold tracking-tight tabular-nums text-emerald-300 sm:text-5xl">+€{total.toFixed(2)}</p>
              </div>
              <div className="hidden h-12 w-px bg-slate-700 sm:block" />
              <div className="pb-1">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Movimientos</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-white">{ingresosFiltrados.length}</p>
              </div>
              <div className="pb-1">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Promedio por ingreso</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-200">€{(ingresosFiltrados.length ? total / ingresosFiltrados.length : 0).toFixed(2)}</p>
              </div>
            </div>
            {tendenciaMensual.cambio !== 0 && (
              <div className={`mt-4 inline-flex max-w-full items-center gap-2 rounded-full border border-slate-700/80 bg-slate-950/40 px-3 py-1.5 text-xs ${tendenciaMensual.tendencia === 'subiendo' ? 'text-emerald-300' : tendenciaMensual.tendencia === 'bajando' ? 'text-rose-300' : 'text-slate-400'}`}>
                {tendenciaMensual.tendencia === 'subiendo' ? <TrendingUp className="h-3.5 w-3.5 shrink-0" /> : <TrendingDown className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{tendenciaMensual.mensaje}</span>
              </div>
            )}
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row xl:min-w-[250px] xl:flex-col">
            <button onClick={abrirNuevoIngreso} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-emerald-950/30 transition hover:-translate-y-0.5 hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/50">
              <Plus className="h-4 w-4" />Nuevo ingreso
            </button>
            <button onClick={exportarCSV} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/40 px-5 py-3.5 text-sm font-semibold text-slate-200 transition hover:border-emerald-400/40 hover:bg-slate-800">
              <Download className="h-4 w-4" />Exportar movimientos
            </button>
          </div>
        </div>

        <div className="relative mt-6 grid grid-cols-1 gap-4 border-t border-slate-700/70 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.8fr)] lg:items-center">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-300">Objetivo mensual · €{metaIngresos.meta.toFixed(2)}</span>
              <span className="font-semibold tabular-nums text-emerald-300">{metaIngresos.progreso.toFixed(1)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
              <div className={`h-full rounded-full transition-all duration-700 ${metaIngresos.alcanzada ? 'bg-emerald-300' : 'bg-gradient-to-r from-emerald-600 to-emerald-400'}`} style={{ width: `${Math.min(metaIngresos.progreso, 100)}%` }} />
            </div>
            <p className="mt-2 text-xs text-slate-400">{metaIngresos.alcanzada ? 'Objetivo mensual alcanzado' : `Faltan €${Math.max(0, metaIngresos.meta - total).toFixed(2)} para alcanzar el objetivo`}</p>
          </div>
          <div className="flex flex-col gap-2 text-xs leading-relaxed text-slate-400 lg:border-l lg:border-slate-700/70 lg:pl-5">
            <span className="inline-flex items-center gap-2 font-semibold text-slate-300"><Shield className="h-3.5 w-3.5 text-emerald-400" />Datos contabilizados</span>
            <span>Solo se muestran ingresos reales registrados en tus cuentas; las previsiones no alteran tus saldos.</span>
          </div>
        </div>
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

      <IncomeFilters
        filtrosActivos={filtrosActivos}
        filtroMes={filtroMes}
        setFiltroMes={setFiltroMes}
        filtroMetodo={filtroMetodo}
        setFiltroMetodo={setFiltroMetodo}
        filtroCuenta={filtroCuenta}
        setFiltroCuenta={setFiltroCuenta}
        filtroCategoria={filtroCategoria}
        setFiltroCategoria={setFiltroCategoria}
        obtenerMesesDisponibles={obtenerMesesDisponibles}
        formatearMesTexto={formatearMesTexto}
        metodosRecepcionDisponibles={metodosRecepcionDisponibles}
        cuentasDisponibles={cuentasDisponibles}
        categoriasDisponibles={categoriasDisponibles}
      />

      {resumenCategorias.length > 0 && (
        <section className="rounded-2xl border border-slate-800/90 bg-[#0f1a2a] p-4 shadow-lg shadow-black/10 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">De dónde vienen tus ingresos</h2>
              <p className="mt-1 text-xs text-slate-400">Fuentes principales del periodo seleccionado</p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-300"><PieChart className="h-4 w-4" /></span>
          </div>
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            {resumenCategorias.map((item) => (
              <div key={item.categoria} className="min-w-0">
                <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold text-slate-200">{item.categoria}</span>
                    <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${item.tipo === 'fijo' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-amber-500/10 text-amber-200'}`}>{item.tipo === 'fijo' ? 'Fijo' : 'Variable'}</span>
                  </div>
                  <span className="shrink-0 tabular-nums text-slate-400">€{item.total.toFixed(2)} <span className="text-slate-600">· {item.porcentaje.toFixed(0)}%</span></span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full rounded-full transition-all duration-300 ${item.tipo === 'fijo' ? 'bg-gradient-to-r from-emerald-500 to-emerald-300' : 'bg-gradient-to-r from-amber-500 to-orange-400'}`} style={{ width: `${Math.min(item.porcentaje, 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800/80 pt-3 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" />Ingresos fijos · €{analisisTiposIngresos.fijos.toFixed(2)}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-400" />Ingresos variables · €{analisisTiposIngresos.variables.toFixed(2)}</span>
          </div>
        </section>
      )}

<section aria-label="Todos los ingresos" className="min-w-0 overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0f1a2a] shadow-xl shadow-black/10">
            <div className="flex flex-col gap-3 border-b border-slate-800/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-white">
                    {filtroMes ? 'Ingresos de ' + formatearMesTexto(filtroMes) : 'Todos los ingresos'}
                  </h2>
                  <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-slate-300">
                    {ingresosFiltrados.length} {ingresosFiltrados.length === 1 ? 'movimiento' : 'movimientos'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">Un listado claro de tus entradas registradas</p>
              </div>
              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="text-xs text-slate-400">Total del listado</span>
                <strong className="text-sm font-bold tabular-nums text-emerald-300">+€{total.toFixed(2)}</strong>
              </div>
            </div>

            {ingresosFiltrados.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-slate-400">
                  <Wallet className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-200">No hay ingresos para mostrar</p>
                <p className="mt-1 text-xs text-slate-400">Prueba a cambiar los filtros o registra un nuevo ingreso.</p>
              </div>
            ) : (
              <div role="list" aria-label="Movimientos de ingresos" className="divide-y divide-slate-800/80">
                {ingresosFiltrados.map((ingreso) => {
                  const cuentaNombre = String(ingreso.cuenta || '').trim();
                  const tipo = estadisticasCategorias[ingreso.categoria]?.tipo || 'variable';
                  return (
                    <article role="listitem" key={ingreso.id} className="flex min-w-0 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-slate-800/30 sm:px-5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-500/10 text-emerald-300">
                        <Wallet className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <p className="max-w-full truncate text-sm font-semibold text-slate-100">{ingreso.concepto}</p>
                          <span className="max-w-full truncate rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">{ingreso.categoria || 'Sin categoría'}</span>
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${tipo === 'fijo' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-amber-500/10 text-amber-200'}`}>{tipo === 'fijo' ? 'Fijo' : 'Variable'}</span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-slate-400">
                          <span>{String(ingreso.fecha || '').slice(0, 10)}</span>
                          <span className="px-1.5 text-slate-700">·</span>
                          <span aria-label="Cuenta de entrada">{cuentaNombre || 'Sin cuenta registrada'}</span>
                          <span className="px-1.5 text-slate-700">·</span>
                          <span>{ingreso.metodo || 'Sin método'}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                        <strong className="whitespace-nowrap text-sm font-bold tabular-nums text-emerald-300">+€{Number(ingreso.monto || 0).toFixed(2)}</strong>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => editarIngreso(ingreso)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-400 transition hover:border-sky-500/40 hover:bg-sky-500/10 hover:text-sky-300 disabled:opacity-40"
                            title="Editar ingreso"
                            aria-label={`Editar ingreso ${ingreso.concepto || ''}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => eliminarIngreso(ingreso)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-40"
                            title="Anular ingreso"
                            aria-label={`Anular ingreso ${ingreso.concepto || ''}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            <div className="border-t border-slate-800/80 bg-slate-950/30 px-4 py-2.5 sm:px-5">
              <p className="text-[11px] text-slate-400">Solo se muestran ingresos contabilizados en tus cuentas.</p>
            </div>
          </section>
    </div>
  );
}
