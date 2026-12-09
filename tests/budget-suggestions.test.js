import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestBudget } from '../src/lib/budget-suggestions.js'

const g = (fecha, monto, categoria = 'Restaurantes') => ({
  fecha,
  monto,
  categoria,
})

test('sugiere la mediana de los tres meses anteriores, redondeada a 5 €', () => {
  const expenses = [
    g('2026-09-03', 120),
    g('2026-09-20', 50.5),
    g('2026-10-10', 185),
    g('2026-11-02', 600), // un mes raro no dispara la sugerencia
    g('2026-12-01', 999), // el propio mes no cuenta
    g('2026-10-05', 80, 'Transporte'),
  ]
  const suggestion = suggestBudget(expenses, 'Restaurantes', '2026-12')
  assert.equal(suggestion.cents, 18500)
  assert.deepEqual(
    suggestion.months.map((item) => item.month),
    ['2026-09', '2026-10', '2026-11'],
  )
  assert.equal(suggestion.months[0].cents, 17050)
})

test('cuenta los meses sin gasto y cruza el cambio de año', () => {
  const expenses = [g('2026-11-10', 40), g('2026-12-10', 61)]
  assert.equal(suggestBudget(expenses, 'Restaurantes', '2027-01').cents, 4000)
})

test('no sugiere nada sin al menos dos meses con gasto', () => {
  assert.equal(
    suggestBudget([g('2026-11-10', 40)], 'Restaurantes', '2026-12'),
    null,
  )
  assert.equal(suggestBudget([], 'Restaurantes', '2026-12'), null)
  assert.equal(suggestBudget([g('2026-11-10', 40)], '', '2026-12'), null)
})
