import test from 'node:test'
import assert from 'node:assert/strict'
import {
  budgetLevel,
  budgetMonthStatus,
  daysLeftInMonth,
} from '../src/lib/budget-month.js'
import {
  planAutomaticBudgetCopy,
  planBudgetCopyInto,
  previousMonth,
} from '../src/lib/budget-copy.js'

const budget = (month, category, amount) => ({
  id: month + category,
  month,
  category,
  amount,
})

test('el nivel distingue dentro, cerca del límite y pasado', () => {
  assert.equal(budgetLevel(10000, 5000), 'ok')
  assert.equal(budgetLevel(10000, 8000), 'warning')
  assert.equal(budgetLevel(10000, 10000), 'warning')
  assert.equal(budgetLevel(10000, 11170), 'over')
  assert.equal(budgetLevel(0, 0), 'ok')
  assert.equal(budgetLevel(0, 1), 'over')
})

test('suma lo gastado del mes por categoría en céntimos y ordena por uso', () => {
  const status = budgetMonthStatus({
    month: '2026-12',
    budgets: [
      budget('2026-12', 'Papá', 500),
      budget('2026-12', 'JEREMI', 100),
      budget('2027-01', 'Salud', 785),
    ],
    expenses: [
      { fecha: '2026-12-03', categoria: 'jeremi', monto: 100.1 },
      { fecha: '2026-12-20', categoria: 'JEREMI', monto: 11.6 },
      { fecha: '2026-12-21', categoria: 'Papa', monto: 0.2 },
      { fecha: '2026-11-30', categoria: 'Papá', monto: 900 },
    ],
  })
  assert.deepEqual(
    status.items.map((item) => [item.category, item.spentCents, item.level]),
    [
      ['JEREMI', 11170, 'over'],
      ['Papá', 20, 'ok'],
    ],
  )
  assert.equal(status.items[0].leftCents, -1170)
  assert.equal(status.plannedCents, 60000)
  assert.equal(status.spentCents, 11190)
  assert.equal(status.leftCents, 48810)
  assert.equal(status.overCount, 1)
})

test('los días restantes solo se dan para el mes en curso', () => {
  const today = new Date(2026, 11, 22)
  assert.equal(daysLeftInMonth('2026-12', today), 10)
  assert.equal(daysLeftInMonth('2027-01', today), null)
})

test('la copia automática solo rellena un mes en curso vacío', () => {
  const list = [budget('2026-11', 'Papá', 500), budget('2026-11', 'Salud', 50)]
  const plan = planAutomaticBudgetCopy(list, '2026-12')
  assert.equal(plan.sourceMonth, '2026-11')
  assert.deepEqual(
    plan.items.map((item) => [item.month, item.category]),
    [
      ['2026-12', 'Papá'],
      ['2026-12', 'Salud'],
    ],
  )
  assert.equal(
    planAutomaticBudgetCopy(
      [...list, budget('2026-12', 'Papá', 400)],
      '2026-12',
    ),
    null,
  )
  assert.equal(planAutomaticBudgetCopy([], '2026-12'), null)
})

test('copiar a un mes futuro usa el último mes anterior con presupuestos', () => {
  const plan = planBudgetCopyInto(
    [budget('2026-12', 'Papá', 500), budget('2027-01', 'Salud', 785)],
    '2027-03',
  )
  assert.equal(plan.sourceMonth, '2027-01')
  assert.equal(previousMonth('2027-01'), '2026-12')
})
