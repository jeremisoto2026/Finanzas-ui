import { apiFetch } from '@/lib/api'
import FinanceDatePicker from '@/components/ui/FinanceDatePicker'
import FinanceSelect from '@/components/ui/FinanceSelect'
import { DEFAULT_INCOME_CATEGORIES } from '@/lib/category-catalog'
import { uniqueCategoryNames } from '@/lib/category-utils'
import { useState, useMemo, useEffect, useCallback } from 'react';
import { localDateInputValue, monthKeyFromDate, parseDateOnlyLocal, sumMoney, sumMoneyBy } from '@/lib/finance-core';
import { useConfirmationDialog } from '@/components/ui/ConfirmationDialog';

// ICONOS LUCIDE REACT para ingresos (paleta verde unificada)
import {
  Download,
  Filter,
  Calendar,
  CreditCard,
  Database,
  Tag,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  Wallet,
  AlertCircle,
  RefreshCw,
  Shield,
  PieChart,
  Plus,
  Save,
  X,
  Pencil,
  Trash2,
} from 'lucide-react';

const normalizeIncomeCategory = (value) => String(value || '').trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-ES')
const FIXED_INCOME_CATEGORIES = new Set(['sueldo', 'pension', 'alquiler recibido', 'subsidio', 'nomina'])

export default function TablaIngresos() {
  const confirm = useConfirmationDialog();
  // Estados para los ingresos registrados en Supabase
  const [ingresosMensuales, setIngresosMensuales] = useState([]);
  const [categoriasCatalogo, setCategoriasCatalogo] = useState(DEFAULT_INCOME_CATEGORIES);
  const [cuentasUsuario, setCuentasUsuario] = useState([]);
  const [cuentasLoading, setCuentasLoading] = useState(true);
  const [cuentasError, setCuentasError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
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

  // Load real data only. Failed requests never populate demo figures.
  useEffect(() => {
    const fetchIngresos = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await apiFetch('/api/ingresos');
        if (!res.ok) throw new Error('No se pudieron cargar los ingresos.');
        const data = await res.json();
        if (!Array.isArray(data)) throw new Error('La respuesta de ingresos no tiene el formato esperado.');
        setIngresosMensuales(data);
      } catch (err) {
        setError(err.message);
        console.error('Error fetching ingresos:', err);
        setIngresosMensuales([]);
      } finally {
        setLoading(false);
      }
    };
    fetchIngresos();
  }, []);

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

      setIngresosMensuales((current) => editingIngresoId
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
      setIngresosMensuales((current) => current.filter((item) => item.id !== ingreso.id))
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

  // ========== CÁLCULOS PRINCIPALES MEJORADOS ==========

  // 1. Total
  const total = sumMoney(ingresosFiltrados, (ingreso) => ingreso.monto || 0);

  // 2. Calcular estadísticas por categoría con clasificación
  const estadisticasCategorias = useMemo(() => {
    const groupedTotals = sumMoneyBy(
      ingresosFiltrados,
      (ingreso) => ingreso.categoria || 'Otros',
      (ingreso) => ingreso.monto || 0
    );
    const categorias = Object.fromEntries(Object.entries(groupedTotals).map(([name, value]) => [
      name,
      { total: value, count: ingresosFiltrados.filter((ingreso) => (ingreso.categoria || 'Otros') === name).length,
        promedio: 0, porcentaje: 0, tipo: 'variable' }
    ]));
    
    // Calcular promedio y porcentaje
    Object.keys(categorias).forEach(categoria => {
      categorias[categoria].promedio = categorias[categoria].total / categorias[categoria].count;
      categorias[categoria].porcentaje = (categorias[categoria].total / total) * 100;
      
      // Determinar tipo de ingreso (FIJO vs VARIABLE)
      // La categoría fija se identifica sin depender de mayúsculas o tildes.
      // La repetición en un mismo mes nunca convierte automáticamente un ingreso en fijo.
      categorias[categoria].tipo = FIXED_INCOME_CATEGORIES.has(normalizeIncomeCategory(categoria))
        ? 'fijo'
        : 'variable';
    });
    
    return categorias;
  }, [ingresosFiltrados, total]);
  // Resumen visual de las cuatro fuentes principales del periodo filtrado.
  const resumenCategorias = useMemo(() => Object.entries(estadisticasCategorias)
    .map(([categoria, datos]) => ({ categoria, ...datos }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 4), [estadisticasCategorias]);

  const filtrosActivos = [filtroMes, filtroMetodo, filtroCuenta, filtroCategoria].filter(Boolean).length;


  // 3. Análisis de ingresos FIJOS vs VARIABLES
  const analisisTiposIngresos = useMemo(() => {
    const categoryStats = Object.values(estadisticasCategorias)
    const fijos = sumMoney(
      categoryStats.filter((item) => item.tipo === 'fijo'),
      (item) => item.total
    )
    const variables = sumMoney(
      categoryStats.filter((item) => item.tipo !== 'fijo'),
      (item) => item.total
    )
    const totalCalculado = sumMoney([fijos, variables])

    return {
      fijos,
      variables,
      porcentajeFijos: totalCalculado > 0 ? (fijos / totalCalculado) * 100 : 0,
      porcentajeVariables: totalCalculado > 0 ? (variables / totalCalculado) * 100 : 0,
      estabilidad: totalCalculado > 0 && fijos >= 0.6 * totalCalculado ? 'Alta' : 'Media',
    }
  }, [estadisticasCategorias]);

  // 4. Calcular categoría principal con más detalles
  const categoriaPrincipal = useMemo(() => {
    const categorias = Object.entries(estadisticasCategorias);
    if (categorias.length === 0) return { nombre: 'N/A', monto: 0, porcentaje: 0, tipo: 'N/A' };
    
    const [nombre, datos] = categorias.sort((a, b) => b[1].total - a[1].total)[0];
    return { 
      nombre, 
      monto: datos.total,
      porcentaje: datos.porcentaje,
      tipo: datos.tipo
    };
  }, [estadisticasCategorias]);

  // 5. Calcular cuenta más usada
  const cuentaMasUsada = useMemo(() => {
    const cuentas = ingresosFiltrados.reduce((acc, ingreso) => {
      acc[ingreso.cuenta] = (acc[ingreso.cuenta] || 0) + 1;
      return acc;
    }, {});
    
    const cuenta = Object.entries(cuentas).sort((a, b) => b[1] - a[1])[0];
    return cuenta ? cuenta[0] : 'N/A';
  }, [ingresosFiltrados]);

  // 6. Calcular método más común
  const metodoMasComun = useMemo(() => {
    const metodos = ingresosFiltrados.reduce((acc, ingreso) => {
      acc[ingreso.metodo] = (acc[ingreso.metodo] || 0) + 1;
      return acc;
    }, {});
    
    const metodo = Object.entries(metodos).sort((a, b) => b[1] - a[1])[0];
    return metodo ? metodo[0] : 'N/A';
  }, [ingresosFiltrados]);

  // 7. Análisis de frecuencia de ingresos
  const analisisFrecuencia = useMemo(() => {
    if (ingresosFiltrados.length === 0) return { promedioDiario: 0, diasConIngresos: 0, ingresoPorDia: 0 };
    
    const fechasUnicas = new Set();
    let totalDias = 0;
    
    ingresosFiltrados.forEach(ingreso => {
      if (ingreso.fecha) {
        fechasUnicas.add(ingreso.fecha.split('T')[0]);
      }
    });
    
    // Calcular promedio por día con ingresos
    const diasConIngresos = fechasUnicas.size;
    const ingresoPorDia = total / diasConIngresos;
    
    // Si tenemos filtro por mes, calcular días totales del mes
    if (filtroMes) {
      const [año, mes] = filtroMes.split('-').map(Number);
      const diasEnMes = new Date(año, mes, 0).getDate();
      totalDias = diasEnMes;
    }
    
    return {
      promedioDiario: diasConIngresos > 0 ? total / diasConIngresos : 0,
      diasConIngresos,
      ingresoPorDia,
      porcentajeDiasConIngresos: totalDias > 0 ? (diasConIngresos / totalDias) * 100 : 0
    };
  }, [ingresosFiltrados, total, filtroMes]);

  // 8. Alertas de ingresos atípicos
  const alertasIngresos = useMemo(() => {
    if (ingresosFiltrados.length < 3) return [];
    
    const alertas = [];
    
    // Calcular promedio y desviación estándar
    const montos = ingresosFiltrados.map(i => i.monto);
    const promedio = montos.reduce((a, b) => a + b, 0) / montos.length;
    const desviacion = Math.sqrt(
      montos.reduce((sq, n) => sq + Math.pow(n - promedio, 2), 0) / montos.length
    );
    
    // Buscar ingresos atípicos (más de 2 desviaciones estándar)
    ingresosFiltrados.forEach(ingreso => {
      if (ingreso.monto > promedio + (2 * desviacion)) {
        alertas.push({
          tipo: 'alto',
          mensaje: `Ingreso inusualmente alto en ${ingreso.concepto}: €${ingreso.monto.toFixed(2)}`,
          categoria: ingreso.categoria,
          monto: ingreso.monto,
          fecha: ingreso.fecha
        });
      }
    });
    
    // Verificar dependencia excesiva de una categoría
    Object.entries(estadisticasCategorias).forEach(([categoria, datos]) => {
      if (datos.porcentaje > 80) {
        alertas.push({
          tipo: 'dependencia',
          mensaje: `Dependes en un ${datos.porcentaje.toFixed(1)}% de ${categoria}`,
          categoria,
          porcentaje: datos.porcentaje
        });
      }
    });
    
    return alertas.slice(0, 3);
  }, [ingresosFiltrados, estadisticasCategorias]);

  // 9. Sugerencia de crecimiento inteligente mejorada
  const sugerenciaCrecimiento = useMemo(() => {
    if (Object.keys(estadisticasCategorias).length === 0) {
      return { categoria: null, crecimientoPotencial: 0, mensaje: '', tipo: 'diversificacion' };
    }
    
    // Priorizar categorías VARIABLES para crecimiento (más fácil de aumentar)
    const categoriasVariables = Object.entries(estadisticasCategorias)
      .filter(([_, datos]) => datos.tipo === 'variable')
      .sort((a, b) => b[1].promedio - a[1].promedio);
    
    if (categoriasVariables.length > 0) {
      const [nombre, datos] = categoriasVariables[0];
      const crecimientoPotencial = datos.promedio * 2;
      
      return {
        categoria: nombre,
        crecimientoPotencial,
        mensaje: `Duplica tu actividad en ${nombre} para ganar ~€${crecimientoPotencial.toFixed(0)} extra/mes`,
        tipo: 'variable',
        porcentajeCrecimiento: 100
      };
    }
    
    // Si solo hay ingresos fijos, sugerir diversificación
    const [nombre, datos] = Object.entries(estadisticasCategorias)
      .sort((a, b) => b[1].total - a[1].total)[0];
    const crecimientoPotencial = datos.total * 0.10;
    
    return {
      categoria: nombre,
      crecimientoPotencial,
      mensaje: `Diversifica añadiendo nuevas fuentes de ingreso, podrías ganar ~€${crecimientoPotencial.toFixed(0)} más/mes`,
      tipo: 'diversificacion',
      porcentajeCrecimiento: 10
    };
  }, [estadisticasCategorias]);

  // 10. Meta de ingresos y progreso (mantenemos esta funcionalidad única)
  const metaIngresos = useMemo(() => {
    // El promedio solo utiliza meses con ingresos reales registrados.
    const meses = obtenerMesesDisponibles.slice(0, 3);
    const movimientosRecientes = ingresosMensuales.filter((ingreso) => meses.includes(monthKeyFromDate(ingreso.fecha)));
    const totalesPorMes = sumMoneyBy(
      movimientosRecientes,
      (ingreso) => monthKeyFromDate(ingreso.fecha),
      (ingreso) => ingreso.monto || 0
    );
    const valores = meses.map((mes) => totalesPorMes[mes]).filter((value) => value !== undefined);
    const promedioUltimosMeses = valores.length > 0 ? sumMoney(valores) / valores.length : 0;
    const meta = promedioUltimosMeses * 1.1;
    const progreso = meta > 0 ? (total / meta) * 100 : 0;

    return {
      meta: Math.round(meta * 100) / 100,
      progreso: Math.min(progreso, 100),
      alcanzada: meta > 0 && total >= meta,
      diferencia: total - meta,
    };
  }, [ingresosMensuales, total, obtenerMesesDisponibles]);

  // 11. Próximos ingresos estimados
  const proximosIngresos = useMemo(() => {
    const ingresosMesActual = ingresosMensuales.filter(ingreso => {
      if (!ingreso.fecha) return false;
      return monthKeyFromDate(ingreso.fecha) === mesActual;
    });
    
    if (ingresosMesActual.length === 0) return [];
    
    const conceptosRecurrentes = {};
    
    ingresosMesActual.forEach(ingreso => {
      const clave = `${ingreso.concepto}-${ingreso.categoria}`;
      
      if (!conceptosRecurrentes[clave]) {
        conceptosRecurrentes[clave] = {
          concepto: ingreso.concepto,
          categoria: ingreso.categoria,
          montos: [],
          cuenta: ingreso.cuenta,
          metodo: ingreso.metodo,
          ultimaFecha: ingreso.fecha
        };
      } else if (String(ingreso.fecha).slice(0, 10) > String(conceptosRecurrentes[clave].ultimaFecha).slice(0, 10)) {
        conceptosRecurrentes[clave].ultimaFecha = ingreso.fecha;
      }
      conceptosRecurrentes[clave].montos.push(ingreso.monto);
    });
    
    const estimaciones = Object.values(conceptosRecurrentes)
      .filter(item => item.montos.length >= 1)
      .map(item => {
        const montoPromedio = sumMoney(item.montos) / item.montos.length;
        const fechaUltima = parseDateOnlyLocal(item.ultimaFecha);
        if (!fechaUltima) return null;

        const proximaFechaEstimada = new Date(fechaUltima);
        if (item.concepto.toLowerCase().includes('salario') ||
            item.concepto.toLowerCase().includes('nómina')) {
          proximaFechaEstimada.setMonth(proximaFechaEstimada.getMonth() + 1, 1);
        } else if (item.categoria === 'Freelance' || item.categoria === 'Consultoría') {
          proximaFechaEstimada.setDate(proximaFechaEstimada.getDate() + 15);
        } else {
          proximaFechaEstimada.setDate(proximaFechaEstimada.getDate() + 30);
        }
        
        return {
          concepto: item.concepto,
          categoria: item.categoria,
          montoEstimado: montoPromedio,
          proximaFecha: localDateInputValue(proximaFechaEstimada),
          confianza: item.montos.length > 1 ? 'Alta' : 'Media',
          cuenta: item.cuenta
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.proximaFecha.localeCompare(b.proximaFecha))
      .slice(0, 3);
    
    return estimaciones;
  }, [ingresosMensuales, mesActual]);

  // 12. Tendencias mensuales mejoradas (igual que TablaGastos)
  const tendenciaMensual = useMemo(() => {
    if (obtenerMesesDisponibles.length < 2) {
      return { cambio: 0, mensaje: 'Datos insuficientes', tendencia: 'neutral' };
    }

    const meses = obtenerMesesDisponibles.slice(0, 2);
    const movimientos = ingresosMensuales.filter((ingreso) => meses.includes(monthKeyFromDate(ingreso.fecha)));
    const totalesPorMes = sumMoneyBy(
      movimientos,
      (ingreso) => monthKeyFromDate(ingreso.fecha),
      (ingreso) => ingreso.monto || 0
    );
    const categoriasPorMes = {};
    movimientos.forEach((ingreso) => {
      const mes = monthKeyFromDate(ingreso.fecha);
      const categoria = ingreso.categoria || 'Otros';
      if (!categoriasPorMes[mes]) categoriasPorMes[mes] = {};
      categoriasPorMes[mes][categoria] = sumMoney([
        categoriasPorMes[mes][categoria] || 0,
        ingreso.monto || 0,
      ]);
    });

    const [mesActualKey, mesAnteriorKey] = meses;
    const actual = totalesPorMes[mesActualKey] || 0;
    const anterior = totalesPorMes[mesAnteriorKey] || 0;

    if (anterior === 0) return { 
      cambio: 0, 
      mensaje: 'Sin datos previos',
      tendencia: 'neutral'
    };
    
    const cambio = ((actual - anterior) / anterior) * 100;
    
    // Analizar cambio en categorías principales
    let analisisCategorias = '';
    if (categoriasPorMes[mesActualKey] && categoriasPorMes[mesAnteriorKey]) {
      const categoriasActual = Object.keys(categoriasPorMes[mesActualKey]);
      const categoriasAnterior = Object.keys(categoriasPorMes[mesAnteriorKey]);
      
      const nuevasCategorias = categoriasActual.filter(c => !categoriasAnterior.includes(c));
      if (nuevasCategorias.length > 0) {
        analisisCategorias = ` Nuevas categorías: ${nuevasCategorias.join(', ')}`;
      }
    }
    
    return {
      cambio,
      tendencia: cambio > 5 ? 'subiendo' : cambio < -5 ? 'bajando' : 'estable',
      mensaje: cambio > 0 
        ? `↑ Aumento del ${Math.abs(cambio).toFixed(1)}% vs ${formatearMesTexto(mesAnteriorKey)}${analisisCategorias}`
        : cambio < 0
        ? `↓ Disminución del ${Math.abs(cambio).toFixed(1)}% vs ${formatearMesTexto(mesAnteriorKey)}${analisisCategorias}`
        : `Sin cambios significativos vs ${formatearMesTexto(mesAnteriorKey)}${analisisCategorias}`
    };
  }, [ingresosMensuales, obtenerMesesDisponibles]);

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
          <p className="text-slate-500 text-sm mt-2">Conectando con tu base de datos</p>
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
                <p className="mb-1 text-xs font-medium uppercase tracking-wider text-slate-500">{filtroMes ? formatearMesTexto(filtroMes) : 'Total histórico filtrado'}</p>
                <p className="text-4xl font-bold tracking-tight tabular-nums text-emerald-300 sm:text-5xl">+€{total.toFixed(2)}</p>
              </div>
              <div className="hidden h-12 w-px bg-slate-700 sm:block" />
              <div className="pb-1">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Movimientos</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-white">{ingresosFiltrados.length}</p>
              </div>
              <div className="pb-1">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Promedio por ingreso</p>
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
            <p className="mt-2 text-xs text-slate-500">{metaIngresos.alcanzada ? 'Objetivo mensual alcanzado' : `Faltan €${Math.max(0, metaIngresos.meta - total).toFixed(2)} para alcanzar el objetivo`}</p>
          </div>
          <div className="flex flex-col gap-2 text-xs leading-relaxed text-slate-400 lg:border-l lg:border-slate-700/70 lg:pl-5">
            <span className="inline-flex items-center gap-2 font-semibold text-slate-300"><Shield className="h-3.5 w-3.5 text-emerald-400" />Datos contabilizados</span>
            <span>Solo se muestran ingresos reales registrados en tus cuentas; las previsiones no alteran tus saldos.</span>
          </div>
        </div>
      </section>

      {formOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setFormOpen(false)
              setEditingIngresoId(null)
            }
          }}
        >
          <form onSubmit={guardarIngreso} role="dialog" aria-modal="true" aria-labelledby="income-dialog-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-400">Libro de ingresos</p>
                <h2 id="income-dialog-title" className="mt-1 text-xl font-semibold text-white">{editingIngresoId ? 'Editar ingreso' : 'Registrar ingreso'}</h2>
                <p className="mt-1 text-sm text-slate-400">El cambio actualizará el movimiento y el saldo de la cuenta.</p>
              </div>
              <button type="button" onClick={() => { setFormOpen(false); setEditingIngresoId(null); }} className="rounded-xl border border-slate-700 p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white" aria-label="Cerrar formulario"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-300 md:col-span-2">Concepto
                <input required value={nuevoIngreso.concepto} onChange={(e) => setNuevoIngreso({ ...nuevoIngreso, concepto: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20" placeholder="Ej. Nómina de noviembre" />
              </label>
              <label className="text-sm font-medium text-slate-300">Importe (€)
                <input required type="number" min="0.01" step="0.01" value={nuevoIngreso.monto} onChange={(e) => setNuevoIngreso({ ...nuevoIngreso, monto: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20" />
              </label>
              <label className="text-sm font-medium text-slate-300">Fecha
                <FinanceDatePicker required value={nuevoIngreso.fecha} onChange={(e) => setNuevoIngreso({ ...nuevoIngreso, fecha: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"  type="date" />
              </label>
              <label className="text-sm font-medium text-slate-300">Categoría
                <FinanceSelect value={nuevoIngreso.categoria} onChange={(e) => setNuevoIngreso({ ...nuevoIngreso, categoria: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20">
                  {categoriasDisponibles.map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}
                </FinanceSelect>
              </label>
              <label className="text-sm font-medium text-slate-300">¿En qué cuenta recibiste el ingreso?
                <FinanceSelect required value={nuevoIngreso.cuentaId} onChange={(e) => setNuevoIngreso({ ...nuevoIngreso, cuentaId: e.target.value })} disabled={cuentasLoading || (!editingIngresoId && !cuentasUsuario.some((account) => account.isActive !== false)) || (Boolean(editingIngresoId) && cuentasUsuario.length === 0)} className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60">
                  <option value="">{cuentasLoading ? 'Cargando cuentas…' : cuentasUsuario.length ? 'Selecciona una cuenta' : 'No hay cuentas disponibles'}</option>
                  {cuentasUsuario.filter((account) => account.isActive !== false || account.id === nuevoIngreso.cuentaId).map((account) => <option key={account.id} value={account.id} disabled={account.isActive === false}>{account.name}{account.isActive === false ? ' · Desactivada' : ''} · {account.currencyCode || 'EUR'}</option>)}
                </FinanceSelect>
                <span className="mt-1 block text-xs font-normal text-slate-500">El importe se sumará al saldo de esta cuenta.</span>
                {cuentasError && (
                  <span role="alert" className="mt-2 flex flex-wrap items-center gap-2 text-xs font-normal text-rose-300">
                    {cuentasError}
                    <button type="button" onClick={() => void cargarCuentasUsuario()} className="rounded-lg border border-rose-700/60 px-2 py-1 font-semibold text-rose-200 hover:bg-rose-950/40">Volver a cargar</button>
                  </span>
                )}
              </label>
              <label className="text-sm font-medium text-slate-300">Método de recepción
                <FinanceSelect value={nuevoIngreso.metodo} onChange={(e) => setNuevoIngreso({ ...nuevoIngreso, metodo: e.target.value })} className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-white outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"><option>Transferencia</option><option>Bizum</option><option>Efectivo</option><option>Tarjeta</option></FinanceSelect>
              </label>
            </div>
            {formError && <p role="alert" className="mt-4 rounded-xl border border-rose-800/50 bg-rose-950/30 px-3 py-2.5 text-sm text-rose-200">{formError}</p>}
            <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-800 pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => { setFormOpen(false); setEditingIngresoId(null); setFormError(''); }} className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800">Cancelar</button>
              <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"><Save className="h-4 w-4" />{saving ? 'Guardando…' : editingIngresoId ? 'Guardar cambios' : 'Registrar ingreso'}</button>
            </div>
          </form>
        </div>
      )}

      {/* FILTROS DEL HISTORIAL */}
      <section aria-label="Filtros de ingresos" className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0f1a2a] shadow-lg shadow-black/10">
        <div className="flex flex-col gap-3 border-b border-slate-800/80 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-500/10 text-emerald-300">
              <Filter className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">Filtrar movimientos</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {filtrosActivos ? filtrosActivos + (filtrosActivos === 1 ? ' filtro activo' : ' filtros activos') : 'Consulta todos tus ingresos o acota el periodo.'}
              </p>
            </div>
          </div>
          {filtrosActivos > 0 && (
            <button
              type="button"
              onClick={() => { setFiltroMes(''); setFiltroMetodo(''); setFiltroCuenta(''); setFiltroCategoria(''); }}
              className="self-start rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:bg-slate-800 sm:self-auto"
            >
              Limpiar filtros
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4 sm:p-5">
          <label className="block min-w-0 text-xs font-semibold text-slate-300">
            <span className="mb-2 flex items-center gap-2"><Calendar className="h-3.5 w-3.5 text-emerald-300" />Periodo</span>
            <span className="relative block">
              <FinanceSelect value={filtroMes} onChange={(e) => setFiltroMes(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-3 pr-9 text-sm text-slate-100 outline-none transition focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/10">
                <option value="">Todos los meses</option>
                {obtenerMesesDisponibles.map((mes) => <option key={mes} value={mes}>{formatearMesTexto(mes)}</option>)}
              </FinanceSelect>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </span>
          </label>
          <label className="block min-w-0 text-xs font-semibold text-slate-300">
            <span className="mb-2 flex items-center gap-2"><CreditCard className="h-3.5 w-3.5 text-cyan-300" />Método de recepción</span>
            <span className="relative block">
              <FinanceSelect value={filtroMetodo} onChange={(e) => setFiltroMetodo(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-3 pr-9 text-sm text-slate-100 outline-none transition focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/10">
                <option value="">Todos los métodos</option>
                {metodosRecepcionDisponibles.map((metodo) => <option key={metodo} value={metodo}>{metodo}</option>)}
              </FinanceSelect>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </span>
          </label>
          <label className="block min-w-0 text-xs font-semibold text-slate-300">
            <span className="mb-2 flex items-center gap-2"><Database className="h-3.5 w-3.5 text-teal-300" />Cuenta de entrada</span>
            <span className="relative block">
              <FinanceSelect value={filtroCuenta} onChange={(e) => setFiltroCuenta(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-3 pr-9 text-sm text-slate-100 outline-none transition focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/10">
                <option value="">Todas las cuentas</option>
                {cuentasDisponibles.map((cuenta) => <option key={cuenta} value={cuenta}>{cuenta}</option>)}
              </FinanceSelect>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </span>
          </label>
          <label className="block min-w-0 text-xs font-semibold text-slate-300">
            <span className="mb-2 flex items-center gap-2"><Tag className="h-3.5 w-3.5 text-amber-300" />Categoría</span>
            <span className="relative block">
              <FinanceSelect value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-3 pr-9 text-sm text-slate-100 outline-none transition focus:border-emerald-400/70 focus:ring-2 focus:ring-emerald-400/10">
                <option value="">Todas las categorías</option>
                {categoriasDisponibles.map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}
              </FinanceSelect>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            </span>
          </label>
        </div>
      </section>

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
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-800/80 pt-3 text-[11px] text-slate-500">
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
                <span className="text-xs text-slate-500">Total del listado</span>
                <strong className="text-sm font-bold tabular-nums text-emerald-300">+€{total.toFixed(2)}</strong>
              </div>
            </div>

            {ingresosFiltrados.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-800 text-slate-500">
                  <Wallet className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-200">No hay ingresos para mostrar</p>
                <p className="mt-1 text-xs text-slate-500">Prueba a cambiar los filtros o registra un nuevo ingreso.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {ingresosFiltrados.map((ingreso) => {
                  const cuentaNombre = String(ingreso.cuenta || '').trim();
                  const tipo = estadisticasCategorias[ingreso.categoria]?.tipo || 'variable';
                  return (
                    <article key={ingreso.id} className="flex min-w-0 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-slate-800/30 sm:px-5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/15 bg-emerald-500/10 text-emerald-300">
                        <Wallet className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <p className="max-w-full truncate text-sm font-semibold text-slate-100">{ingreso.concepto}</p>
                          <span className="max-w-full truncate rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">{ingreso.categoria || 'Sin categoría'}</span>
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${tipo === 'fijo' ? 'bg-emerald-500/10 text-emerald-200' : 'bg-amber-500/10 text-amber-200'}`}>{tipo === 'fijo' ? 'Fijo' : 'Variable'}</span>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-slate-500">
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
              <p className="text-[11px] text-slate-500">Solo se muestran ingresos contabilizados en tus cuentas.</p>
            </div>
          </section>
    </div>
  );
}
