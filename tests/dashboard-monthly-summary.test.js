import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calculateMonthlySummary,
  getMadridMonth,
  sumMovementsForMonth,
} from '../src/lib/dashboard-monthly-summary.js'

test('suma únicamente movimientos del mes seleccionado y redondea a céntimos', () => {
  const expenses = [
    { fecha: '2026-12-01', monto: 5.1 },
    { fecha: '2026-12-15', monto: '2.35' },
    { fecha: '2026-11-30', monto: 99 },
    { fecha: '2026-12-20', monto: 0 },
    { fecha: '2026-12-21', monto: 'no válido' },
  ]

  assert.equal(sumMovementsForMonth(expenses, '2026-12'), 7.45)
})

test('calcula ingresos menos gastos sin alterar los importes de las cuentas', () => {
  const result = calculateMonthlySummary({
    expenses: [{ fecha: '2026-12-02', monto: 5 }],
    incomes: [{ fecha: '2026-12-03', monto: 20 }],
    month: '2026-12',
  })

  assert.deepEqual(result, { expenses: 5, incomes: 20, net: 15 })
})

test('un mes sin movimientos devuelve totales cero y el mes de Madrid usa Europe/Madrid', () => {
  assert.deepEqual(
    calculateMonthlySummary({ expenses: [], incomes: [], month: '2026-10' }),
    { expenses: 0, incomes: 0, net: 0 },
  )
  assert.match(getMadridMonth(new Date('2026-12-02T12:00:00Z')), /^2026-12$/)
})

test('no mezcla gastos ni ingresos de otros meses', () => {
  const result = calculateMonthlySummary({
    expenses: [
      { fecha: '2026-11-30', monto: 40 },
      { fecha: '2026-12-01', monto: 10 },
    ],
    incomes: [
      { fecha: '2026-11-20', monto: 50 },
      { fecha: '2026-12-04', monto: 15 },
    ],
    month: '2026-12',
  })

  assert.deepEqual(result, { expenses: 10, incomes: 15, net: 5 })
})

test('compara el gasto con el mes anterior hasta el mismo día', async () => {
  const { compareWithPreviousMonth } =
    await import('../src/lib/dashboard-monthly-summary.js')
  const expenses = [
    { fecha: '2026-11-03', monto: 100 },
    { fecha: '2026-11-25', monto: 400 },
    { fecha: '2026-12-02', monto: 50.5 },
    { fecha: '2026-12-05', monto: 69.5 },
  ]
  const today = new Date('2026-12-07T10:00:00Z')
  const current = compareWithPreviousMonth({
    expenses,
    month: '2026-12',
    today,
  })
  assert.equal(current.partial, true)
  assert.equal(current.previousCents, 10000)
  assert.equal(current.currentCents, 12000)
  assert.equal(current.changePercent, 20)

  const past = compareWithPreviousMonth({
    expenses,
    month: '2026-12',
    today: new Date('2027-01-15T10:00:00Z'),
  })
  assert.equal(past.partial, false)
  assert.equal(past.previousCents, 50000)
  assert.equal(past.changePercent, -76)

  assert.equal(
    compareWithPreviousMonth({ expenses, month: '2026-11', today }),
    null,
  )
})
