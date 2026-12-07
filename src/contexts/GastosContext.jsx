import { getGastos } from '@/lib/api'
import {
  createContext,
  useContext,
  useState,
  useMemo,
  useCallback,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  EMPTY_MOVEMENTS,
  transactionQueryKeys,
} from '@/lib/transaction-queries'
import { monthKeyFromDate, sumMoney, sumMoneyBy } from '@/lib/finance-core'

const GastosContext = createContext()

export function GastosProvider({ children }) {
  // Movimientos de gasto contabilizados del libro financiero.
  const gastosQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const gastosMensuales = Array.isArray(gastosQuery.data)
    ? gastosQuery.data
    : EMPTY_MOVEMENTS
  const loading = gastosQuery.isPending
  const error = gastosQuery.error?.message || null

  // Estados de filtros
  const [filtroMes, setFiltroMes] = useState('')
  const [filtroMetodo, setFiltroMetodo] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')

  // La consulta compartida evita duplicar peticiones y se invalida desde las mutaciones.

  // 3. Meses disponibles únicamente a partir de movimientos reales contabilizados.
  const obtenerMesesDisponibles = useMemo(() => {
    const months = new Set()
    gastosMensuales.forEach((gasto) => {
      const value = String(gasto.fecha || '').slice(0, 7)
      if (/^\d{4}-\d{2}$/.test(value)) months.add(value)
    })
    return Array.from(months).sort((a, b) => b.localeCompare(a))
  }, [gastosMensuales])

  // 4. Función para formatear mes a texto
  const formatearMesTexto = useCallback((mesFormato) => {
    if (!mesFormato) return ''
    const [año, mes] = mesFormato.split('-')
    const fecha = new Date(año, parseInt(mes) - 1)
    return fecha.toLocaleDateString('es-ES', {
      month: 'long',
      year: 'numeric',
    })
  }, [])

  // ========== COMBINAR Y FILTRAR DATOS ==========

  // Combinar TODOS los gastos HISTÓRICOS
  // El histórico de gastos sale únicamente del libro mayor (movimientos contabilizados).
  // Pagos fijos y cuotas son compromisos/estados; no se convierten en cargos de caja.
  const todosLosGastos = useMemo(
    () => gastosMensuales.map((gasto) => ({ ...gasto, origen: 'normal' })),
    [gastosMensuales],
  )

  // Filtrar gastos combinados
  const gastosFiltrados = useMemo(() => {
    return todosLosGastos.filter((gasto) => {
      if (!gasto.fecha) return false

      const mesGasto = monthKeyFromDate(gasto.fecha)
      if (!mesGasto) return false

      const cumpleMes = !filtroMes || mesGasto === filtroMes
      const cumpleMetodo = !filtroMetodo || gasto.metodo === filtroMetodo
      const cumpleCategoria =
        !filtroCategoria || gasto.categoria === filtroCategoria

      return cumpleMes && cumpleMetodo && cumpleCategoria
    })
  }, [todosLosGastos, filtroMes, filtroMetodo, filtroCategoria])

  // ========== CÁLCULOS ==========

  // 1. Total de gastos filtrados
  const totalGastosFiltrados = useMemo(() => {
    return sumMoney(gastosFiltrados, (gasto) => gasto.monto || 0)
  }, [gastosFiltrados])

  // 2. Gastos por categoría (para ResumenGastos)
  const gastosPorCategoria = useMemo(() => {
    return sumMoneyBy(
      gastosFiltrados,
      (gasto) => gasto.categoria || 'Otros',
      (gasto) => gasto.monto || 0,
    )
  }, [gastosFiltrados])

  // 3. Estadísticas por tipo de gasto
  const estadisticasPorTipo = useMemo(
    () => ({
      normal: {
        total: sumMoney(gastosFiltrados, (gasto) => gasto.monto || 0),
        count: gastosFiltrados.length,
        label: 'Gastos registrados',
      },
    }),
    [gastosFiltrados],
  )

  // ========== DATOS DEL MES ACTUAL ==========

  // 1. Obtener el mes actual en formato YYYY-MM
  const getMesActual = useMemo(() => {
    const ahora = new Date()
    const año = ahora.getFullYear()
    const mes = ahora.getMonth() + 1
    return `${año}-${mes.toString().padStart(2, '0')}`
  }, [])

  // 2. Gastos del mes actual (sin filtros adicionales)
  const gastosMesActual = useMemo(() => {
    return todosLosGastos.filter((gasto) => {
      if (!gasto.fecha) return false
      return monthKeyFromDate(gasto.fecha) === getMesActual
    })
  }, [todosLosGastos, getMesActual])

  // 3. Total del mes actual
  const totalMesActual = useMemo(() => {
    return sumMoney(gastosMesActual, (gasto) => gasto.monto || 0)
  }, [gastosMesActual])

  // 4. Gastos por categoría del mes actual
  const gastosPorCategoriaMesActual = useMemo(() => {
    return sumMoneyBy(
      gastosMesActual,
      (gasto) => gasto.categoria || 'Otros',
      (gasto) => gasto.monto || 0,
    )
  }, [gastosMesActual])

  // 5. Estadísticas por tipo para el mes actual
  const estadisticasPorTipoMesActual = useMemo(
    () => ({
      normal: {
        total: sumMoney(gastosMesActual, (gasto) => gasto.monto || 0),
        count: gastosMesActual.length,
        label: 'Gastos registrados',
      },
    }),
    [gastosMesActual],
  )

  // Valor del contexto
  const value = useMemo(
    () => ({
      // Estados
      gastosMensuales,
      loading,
      error,
      filtroMes,
      filtroMetodo,
      filtroCategoria,

      // Setters
      setFiltroMes,
      setFiltroMetodo,
      setFiltroCategoria,

      // Funciones
      obtenerMesesDisponibles,
      formatearMesTexto,

      // Datos combinados y filtrados
      todosLosGastos,
      gastosFiltrados,

      // Cálculos
      totalGastosFiltrados,
      gastosPorCategoria,
      estadisticasPorTipo,

      // ========== NUEVOS DATOS DEL MES ACTUAL ==========
      // Mes actual
      mesActual: getMesActual,

      // Datos del mes actual
      gastosMesActual,
      totalMesActual,
      gastosPorCategoriaMesActual,
      estadisticasPorTipoMesActual,

      // ========== FUNCIONES ÚTILES ==========
      // Función para formatear el mes actual
      formatearMesActual: () => formatearMesTexto(getMesActual),

      // Función para obtener datos de un mes específico
      getDatosPorMes: (mesFormato) => {
        if (!mesFormato) return { gastos: [], total: 0, porCategoria: {} }

        const gastosDelMes = todosLosGastos.filter((gasto) => {
          if (!gasto.fecha) return false
          return monthKeyFromDate(gasto.fecha) === mesFormato
        })

        const totalDelMes = sumMoney(gastosDelMes, (gasto) => gasto.monto || 0)
        const porCategoriaDelMes = sumMoneyBy(
          gastosDelMes,
          (gasto) => gasto.categoria || 'Otros',
          (gasto) => gasto.monto || 0,
        )

        return {
          gastos: gastosDelMes,
          total: totalDelMes,
          porCategoria: porCategoriaDelMes,
          count: gastosDelMes.length,
        }
      },
    }),
    [
      gastosMensuales,
      loading,
      error,
      filtroMes,
      filtroMetodo,
      filtroCategoria,
      setFiltroMes,
      setFiltroMetodo,
      setFiltroCategoria,
      obtenerMesesDisponibles,
      formatearMesTexto,
      todosLosGastos,
      gastosFiltrados,
      totalGastosFiltrados,
      gastosPorCategoria,
      estadisticasPorTipo,
      getMesActual,
      gastosMesActual,
      totalMesActual,
      gastosPorCategoriaMesActual,
      estadisticasPorTipoMesActual,
    ],
  )

  return (
    <GastosContext.Provider value={value}>{children}</GastosContext.Provider>
  )
}

export const useGastos = () => {
  const context = useContext(GastosContext)
  if (!context) {
    throw new Error('useGastos debe ser usado dentro de un GastosProvider')
  }
  return context
}
