import test from 'node:test'
import assert from 'node:assert/strict'
import { nextMonth, planBudgetCopy } from '../src/lib/budget-copy.js'

const budget = (month, category, amount, notes = '') => ({
  id: `${month}-${category}`,
  month,
  category,
  amount,
  notes,
})

test('nextMonth cruza el cambio de año', () => {
  assert.equal(nextMonth('2026-12'), '2027-01')
  assert.equal(nextMonth('2027-01'), '2027-02')
})

test('copia los presupuestos del mes en curso al mes siguiente', () => {
  const plan = planBudgetCopy(
    [
      budget('2026-12', 'JEREMI', 100, 'Jeremi'),
      budget('2026-12', 'Papá', 500),
    ],
    '2026-12',
  )
  assert.equal(plan.sourceMonth, '2026-12')
  assert.equal(plan.targetMonth, '2027-01')
  assert.deepEqual(plan.items, [
    { month: '2027-01', category: 'JEREMI', amount: 100, notes: 'Jeremi' },
    { month: '2027-01', category: 'Papá', amount: 500, notes: '' },
  ])
})

test('si el mes en curso no tiene presupuestos, rellena ese mes', () => {
  const plan = planBudgetCopy([budget('2026-12', 'Papá', 500)], '2027-01')
  assert.equal(plan.sourceMonth, '2026-12')
  assert.equal(plan.targetMonth, '2027-01')
})

test('no duplica categorías que el mes de destino ya tiene', () => {
  const plan = planBudgetCopy(
    [
      budget('2026-12', 'JEREMI', 100),
      budget('2026-12', 'Papá', 500),
      budget('2027-01', 'papa', 450),
    ],
    '2026-12',
  )
  assert.deepEqual(
    plan.items.map((item) => item.category),
    ['JEREMI'],
  )
})

test('no propone nada si ya está todo copiado o no hay presupuestos', () => {
  assert.equal(
    planBudgetCopy(
      [budget('2026-12', 'Papá', 500), budget('2027-01', 'Papá', 500)],
      '2026-12',
    ),
    null,
  )
  assert.equal(planBudgetCopy([], '2026-12'), null)
})
