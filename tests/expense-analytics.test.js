import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateExpenseSummary } from '../src/lib/expense-analytics.js'

test('agrupa los gastos por categoría y ordena las cuatro principales', () => {
  const result = calculateExpenseSummary([
    { categoria: 'Alimentación', monto: 10.1 },
    { categoria: 'Alimentación', monto: 2.2 },
    { categoria: 'Vivienda', monto: 100 },
    { categoria: 'Transporte', monto: 20 },
    { categoria: 'Salud', monto: 15 },
    { categoria: 'Ocio', monto: 5 },
  ])

  assert.equal(result.total, 152.3)
  assert.deepEqual(result.resumenCategorias, [
    { categoria: 'Vivienda', importe: 100 },
    { categoria: 'Transporte', importe: 20 },
    { categoria: 'Salud', importe: 15 },
    { categoria: 'Alimentación', importe: 12.3 },
  ])
  assert.equal(result.estadisticasPorTipo.normal.count, 6)
})

test('normaliza gastos sin categoría y mantiene un resultado vacío estable', () => {
  const empty = calculateExpenseSummary()
  const uncategorized = calculateExpenseSummary([
    { monto: 0.1 },
    { categoria: '', monto: 0.2 },
  ])

  assert.equal(empty.total, 0)
  assert.deepEqual(empty.resumenCategorias, [])
  assert.deepEqual(uncategorized.resumenCategorias, [
    { categoria: 'Sin categoría', importe: 0.3 },
  ])
})
