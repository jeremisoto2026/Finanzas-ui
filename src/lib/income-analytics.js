import {
  localDateInputValue,
  monthKeyFromDate,
  parseDateOnlyLocal,
  sumMoney,
  sumMoneyBy,
} from './finance-core.js'

const normalizeIncomeCategory = (value) =>
  String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es-ES')

const FIXED_INCOME_CATEGORIES = new Set([
  'sueldo',
  'pension',
  'alquiler recibido',
  'subsidio',
  'nomina',
])

/**
 * Builds the analytical view for the income screen without React state.
 *
 * @param {{
 *   filteredIncomes?: Array<Record<string, any>>,
 *   allIncomes?: Array<Record<string, any>>,
 *   currentMonth?: string,
 *   selectedMonth?: string,
 *   availableMonths?: string[],
 *   formatMonth?: (month: string) => string,
 * }} options
 */
export function calculateIncomeAnalytics({
  filteredIncomes = [],
  allIncomes = [],
  currentMonth = '',
  selectedMonth = '',
  availableMonths = [],
  formatMonth = (month) => month,
}) {
  const total = sumMoney(filteredIncomes, (income) => income.monto || 0)

  const groupedTotals = sumMoneyBy(
    filteredIncomes,
    (income) => income.categoria || 'Otros',
    (income) => income.monto || 0,
  )
  const estadisticasCategorias = Object.fromEntries(
    Object.entries(groupedTotals).map(([name, value]) => [
      name,
      {
        total: value,
        count: filteredIncomes.filter(
          (income) => (income.categoria || 'Otros') === name,
        ).length,
        promedio: 0,
        porcentaje: 0,
        tipo: 'variable',
      },
    ]),
  )

  Object.keys(estadisticasCategorias).forEach((categoria) => {
    const stats = estadisticasCategorias[categoria]
    stats.promedio = stats.total / stats.count
    stats.porcentaje = total > 0 ? (stats.total / total) * 100 : 0
    stats.tipo = FIXED_INCOME_CATEGORIES.has(normalizeIncomeCategory(categoria))
      ? 'fijo'
      : 'variable'
  })

  const resumenCategorias = Object.entries(estadisticasCategorias)
    .map(([categoria, datos]) => ({ categoria, ...datos }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 4)

  const categoryStats = Object.values(estadisticasCategorias)
  const fijos = sumMoney(
    categoryStats.filter((item) => item.tipo === 'fijo'),
    (item) => item.total,
  )
  const variables = sumMoney(
    categoryStats.filter((item) => item.tipo !== 'fijo'),
    (item) => item.total,
  )
  const totalCalculado = sumMoney([fijos, variables])
  const analisisTiposIngresos = {
    fijos,
    variables,
    porcentajeFijos: totalCalculado > 0 ? (fijos / totalCalculado) * 100 : 0,
    porcentajeVariables:
      totalCalculado > 0 ? (variables / totalCalculado) * 100 : 0,
    estabilidad:
      totalCalculado > 0 && fijos >= 0.6 * totalCalculado ? 'Alta' : 'Media',
  }

  const categorias = Object.entries(estadisticasCategorias)
  const principal = categorias.sort((a, b) => b[1].total - a[1].total)[0]
  const categoriaPrincipal = principal
    ? {
        nombre: principal[0],
        monto: principal[1].total,
        porcentaje: principal[1].porcentaje,
        tipo: principal[1].tipo,
      }
    : { nombre: 'N/A', monto: 0, porcentaje: 0, tipo: 'N/A' }

  /** @type {Record<string, number>} */
  const cuentas = {}
  /** @type {Record<string, number>} */
  const metodos = {}
  filteredIncomes.forEach((income) => {
    const account = income.cuenta || ''
    const method = income.metodo || ''
    cuentas[account] = (cuentas[account] || 0) + 1
    metodos[method] = (metodos[method] || 0) + 1
  })
  const mostUsedAccount = Object.entries(cuentas).sort((a, b) => b[1] - a[1])[0]
  const mostUsedMethod = Object.entries(metodos).sort((a, b) => b[1] - a[1])[0]
  const cuentaMasUsada = mostUsedAccount ? mostUsedAccount[0] : 'N/A'
  const metodoMasComun = mostUsedMethod ? mostUsedMethod[0] : 'N/A'

  let analisisFrecuencia = {
    promedioDiario: 0,
    diasConIngresos: 0,
    ingresoPorDia: 0,
  }
  if (filteredIncomes.length > 0) {
    const fechasUnicas = new Set()
    filteredIncomes.forEach((income) => {
      if (income.fecha) fechasUnicas.add(income.fecha.split('T')[0])
    })

    const diasConIngresos = fechasUnicas.size
    const ingresoPorDia = diasConIngresos > 0 ? total / diasConIngresos : 0
    let totalDias = 0
    if (selectedMonth) {
      const [year, month] = selectedMonth.split('-').map(Number)
      totalDias = new Date(year, month, 0).getDate()
    }
    analisisFrecuencia = {
      promedioDiario: diasConIngresos > 0 ? total / diasConIngresos : 0,
      diasConIngresos,
      ingresoPorDia,
      porcentajeDiasConIngresos:
        totalDias > 0 ? (diasConIngresos / totalDias) * 100 : 0,
    }
  }

  const alertasIngresos = []
  if (filteredIncomes.length >= 3) {
    const amounts = filteredIncomes.map((income) => income.monto)
    const average =
      amounts.reduce((sum, amount) => sum + amount, 0) / amounts.length
    const deviation = Math.sqrt(
      amounts.reduce((sum, amount) => sum + Math.pow(amount - average, 2), 0) /
        amounts.length,
    )

    filteredIncomes.forEach((income) => {
      if (income.monto > average + 2 * deviation) {
        alertasIngresos.push({
          tipo: 'alto',
          mensaje:
            'Ingreso inusualmente alto en ' +
            income.concepto +
            ': €' +
            income.monto.toFixed(2),
          categoria: income.categoria,
          monto: income.monto,
          fecha: income.fecha,
        })
      }
    })

    Object.entries(estadisticasCategorias).forEach(([categoria, stats]) => {
      if (stats.porcentaje > 80) {
        alertasIngresos.push({
          tipo: 'dependencia',
          mensaje:
            'Dependes en un ' +
            stats.porcentaje.toFixed(1) +
            '% de ' +
            categoria,
          categoria,
          porcentaje: stats.porcentaje,
        })
      }
    })
  }
  const alertasLimitadas = alertasIngresos.slice(0, 3)

  let sugerenciaCrecimiento
  if (Object.keys(estadisticasCategorias).length === 0) {
    sugerenciaCrecimiento = {
      categoria: null,
      crecimientoPotencial: 0,
      mensaje: '',
      tipo: 'diversificacion',
    }
  } else {
    const categoriasVariables = Object.entries(estadisticasCategorias)
      .filter(([, stats]) => stats.tipo === 'variable')
      .sort((a, b) => b[1].promedio - a[1].promedio)

    if (categoriasVariables.length > 0) {
      const [nombre, stats] = categoriasVariables[0]
      const crecimientoPotencial = stats.promedio * 2
      sugerenciaCrecimiento = {
        categoria: nombre,
        crecimientoPotencial,
        mensaje:
          'Duplica tu actividad en ' +
          nombre +
          ' para ganar ~€' +
          crecimientoPotencial.toFixed(0) +
          ' extra/mes',
        tipo: 'variable',
        porcentajeCrecimiento: 100,
      }
    } else {
      const [nombre, stats] = Object.entries(estadisticasCategorias).sort(
        (a, b) => b[1].total - a[1].total,
      )[0]
      const crecimientoPotencial = stats.total * 0.1
      sugerenciaCrecimiento = {
        categoria: nombre,
        crecimientoPotencial,
        mensaje:
          'Diversifica añadiendo nuevas fuentes de ingreso, podrías ganar ~€' +
          crecimientoPotencial.toFixed(0) +
          ' más/mes',
        tipo: 'diversificacion',
        porcentajeCrecimiento: 10,
      }
    }
  }

  const recentMonths = availableMonths.slice(0, 3)
  const recentMovements = allIncomes.filter((income) =>
    recentMonths.includes(monthKeyFromDate(income.fecha)),
  )
  const monthlyTotals = sumMoneyBy(
    recentMovements,
    (income) => monthKeyFromDate(income.fecha),
    (income) => income.monto || 0,
  )
  const recentValues = recentMonths
    .map((month) => monthlyTotals[month])
    .filter((value) => value !== undefined)
  const recentAverage =
    recentValues.length > 0 ? sumMoney(recentValues) / recentValues.length : 0
  const meta = recentAverage * 1.1
  const progreso = meta > 0 ? (total / meta) * 100 : 0
  const metaIngresos = {
    meta: Math.round(meta * 100) / 100,
    progreso: Math.min(progreso, 100),
    alcanzada: meta > 0 && total >= meta,
    diferencia: total - meta,
  }

  const currentMonthIncomes = allIncomes.filter(
    (income) => income.fecha && monthKeyFromDate(income.fecha) === currentMonth,
  )
  const recurrentConcepts = {}
  currentMonthIncomes.forEach((income) => {
    const key =
      String(income.concepto || '') + '-' + String(income.categoria || '')
    if (!recurrentConcepts[key]) {
      recurrentConcepts[key] = {
        concepto: income.concepto,
        categoria: income.categoria,
        montos: [],
        cuenta: income.cuenta,
        metodo: income.metodo,
        ultimaFecha: income.fecha,
      }
    } else if (
      String(income.fecha).slice(0, 10) >
      String(recurrentConcepts[key].ultimaFecha).slice(0, 10)
    ) {
      recurrentConcepts[key].ultimaFecha = income.fecha
    }
    recurrentConcepts[key].montos.push(income.monto)
  })

  const proximosIngresos = Object.values(recurrentConcepts)
    .filter((item) => item.montos.length >= 1)
    .map((item) => {
      const montoPromedio = sumMoney(item.montos) / item.montos.length
      const fechaUltima = parseDateOnlyLocal(item.ultimaFecha)
      if (!fechaUltima) return null

      const proximaFechaEstimada = new Date(fechaUltima)
      const concept = String(item.concepto || '').toLowerCase()
      if (concept.includes('salario') || concept.includes('nómina')) {
        proximaFechaEstimada.setMonth(proximaFechaEstimada.getMonth() + 1, 1)
      } else if (
        item.categoria === 'Freelance' ||
        item.categoria === 'Consultoría'
      ) {
        proximaFechaEstimada.setDate(proximaFechaEstimada.getDate() + 15)
      } else {
        proximaFechaEstimada.setDate(proximaFechaEstimada.getDate() + 30)
      }

      return {
        concepto: item.concepto,
        categoria: item.categoria,
        montoEstimado: montoPromedio,
        proximaFecha: localDateInputValue(proximaFechaEstimada),
        confianza: item.montos.length > 1 ? 'Alta' : 'Media',
        cuenta: item.cuenta,
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.proximaFecha.localeCompare(b.proximaFecha))
    .slice(0, 3)

  const tendenciaMensual = (() => {
    if (availableMonths.length < 2) {
      return { cambio: 0, mensaje: 'Datos insuficientes', tendencia: 'neutral' }
    }

    const months = availableMonths.slice(0, 2)
    const movements = allIncomes.filter((income) =>
      months.includes(monthKeyFromDate(income.fecha)),
    )
    const totalsByMonth = sumMoneyBy(
      movements,
      (income) => monthKeyFromDate(income.fecha),
      (income) => income.monto || 0,
    )
    const categoriesByMonth = {}
    movements.forEach((income) => {
      const month = monthKeyFromDate(income.fecha)
      const category = income.categoria || 'Otros'
      if (!categoriesByMonth[month]) categoriesByMonth[month] = {}
      categoriesByMonth[month][category] = sumMoney([
        categoriesByMonth[month][category] || 0,
        income.monto || 0,
      ])
    })

    const [currentMonthKey, previousMonthKey] = months
    const current = totalsByMonth[currentMonthKey] || 0
    const previous = totalsByMonth[previousMonthKey] || 0
    if (previous === 0) {
      return { cambio: 0, mensaje: 'Sin datos previos', tendencia: 'neutral' }
    }

    const cambio = ((current - previous) / previous) * 100
    let categoryAnalysis = ''
    if (
      categoriesByMonth[currentMonthKey] &&
      categoriesByMonth[previousMonthKey]
    ) {
      const currentCategories = Object.keys(categoriesByMonth[currentMonthKey])
      const previousCategories = Object.keys(
        categoriesByMonth[previousMonthKey],
      )
      const newCategories = currentCategories.filter(
        (category) => !previousCategories.includes(category),
      )
      if (newCategories.length > 0)
        categoryAnalysis = ' Nuevas categorías: ' + newCategories.join(', ')
    }

    let mensaje
    if (cambio > 0) {
      mensaje =
        '↑ Aumento del ' +
        Math.abs(cambio).toFixed(1) +
        '% vs ' +
        formatMonth(previousMonthKey) +
        categoryAnalysis
    } else if (cambio < 0) {
      mensaje =
        '↓ Disminución del ' +
        Math.abs(cambio).toFixed(1) +
        '% vs ' +
        formatMonth(previousMonthKey) +
        categoryAnalysis
    } else {
      mensaje =
        'Sin cambios significativos vs ' +
        formatMonth(previousMonthKey) +
        categoryAnalysis
    }
    return {
      cambio,
      tendencia: cambio > 5 ? 'subiendo' : cambio < -5 ? 'bajando' : 'estable',
      mensaje,
    }
  })()

  return {
    total,
    estadisticasCategorias,
    resumenCategorias,
    analisisTiposIngresos,
    categoriaPrincipal,
    cuentaMasUsada,
    metodoMasComun,
    analisisFrecuencia,
    alertasIngresos: alertasLimitadas,
    sugerenciaCrecimiento,
    metaIngresos,
    proximosIngresos,
    tendenciaMensual,
  }
}
