import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateIncomeAnalytics } from '../src/lib/income-analytics.js'

const formatMonth = (month) => month

const incomes = [
  {
    concepto: 'Salario',
    categoria: 'Nómina',
    monto: 1000,
    fecha: '2026-12-01',
    cuenta: 'Revolut',
    metodo: 'Transferencia',
  },
  {
    concepto: 'Propinas',
    categoria: 'Propinas',
    monto: 200,
    fecha: '2026-12-15',
    cuenta: 'Efectivo',
    metodo: 'Efectivo',
  },
  {
    concepto: 'Salario anterior',
    categoria: 'Nómina',
    monto: 950,
    fecha: '2026-11-01',
    cuenta: 'Revolut',
    metodo: 'Transferencia',
  },
]

test('clasifica ingresos fijos por categoría, sin confundir ingresos variables', () => {
  const result = calculateIncomeAnalytics({
    filteredIncomes: incomes.slice(0, 2),
    allIncomes: incomes,
    currentMonth: '2026-12',
    selectedMonth: '2026-12',
    availableMonths: ['2026-12', '2026-11'],
    formatMonth,
  })

  assert.equal(result.total, 1200)
  assert.equal(result.estadisticasCategorias['Nómina'].tipo, 'fijo')
  assert.equal(result.estadisticasCategorias.Propinas.tipo, 'variable')
  assert.equal(result.analisisTiposIngresos.fijos, 1000)
  assert.equal(result.analisisTiposIngresos.variables, 200)
  assert.equal(result.resumenCategorias[0].categoria, 'Nómina')
})

test('calcula objetivo, tendencia y próxima fecha de nómina a partir de movimientos reales', () => {
  const result = calculateIncomeAnalytics({
    filteredIncomes: incomes.slice(0, 2),
    allIncomes: incomes,
    currentMonth: '2026-12',
    availableMonths: ['2026-12', '2026-11'],
    formatMonth,
  })

  assert.equal(result.metaIngresos.meta, 1182.5)
  assert.equal(result.metaIngresos.progreso, 100)
  assert.equal(result.metaIngresos.diferencia, 17.5)
  assert.equal(result.tendenciaMensual.tendencia, 'subiendo')
  assert.ok(
    Math.abs(result.tendenciaMensual.cambio - 26.31578947368421) < 0.000001,
  )
  assert.equal(
    result.proximosIngresos.some(
      (item) =>
        item.concepto === 'Salario' && item.proximaFecha === '2027-01-01',
    ),
    true,
  )
})

test('devuelve métricas vacías estables cuando no hay ingresos', () => {
  const result = calculateIncomeAnalytics({
    filteredIncomes: [],
    allIncomes: [],
    currentMonth: '2026-12',
    availableMonths: [],
    formatMonth,
  })

  assert.equal(result.total, 0)
  assert.deepEqual(result.resumenCategorias, [])
  assert.equal(result.cuentaMasUsada, 'N/A')
  assert.equal(result.metodoMasComun, 'N/A')
  assert.equal(result.tendenciaMensual.tendencia, 'neutral')
  assert.equal(result.proximosIngresos.length, 0)
})
