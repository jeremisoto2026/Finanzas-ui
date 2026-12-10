import test from 'node:test'
import assert from 'node:assert/strict'
import {
  periodRange,
  shiftPeriod,
  inRange,
  periodLabel,
  percentChange,
  groupExpensesByDay,
  categoriesBySpend,
} from '../src/lib/expense-periods.js'

test('las semanas empiezan en lunes y los meses cubren todos sus días', () => {
  assert.deepEqual(periodRange('semana', '2026-12-06'), {
    start: '2026-11-30',
    end: '2026-12-06',
  })
  assert.deepEqual(periodRange('semana', '2026-12-07'), {
    start: '2026-12-07',
    end: '2026-12-13',
  })
  assert.deepEqual(periodRange('mes', '2026-02-15'), {
    start: '2026-02-01',
    end: '2026-02-28',
  })
  assert.deepEqual(periodRange('mes', '2028-02-10'), {
    start: '2028-02-01',
    end: '2028-02-29',
  })
  assert.deepEqual(periodRange('ano', '2026-07-01'), {
    start: '2026-01-01',
    end: '2026-12-31',
  })
  assert.equal(periodRange('mes', 'no-es-fecha'), null)
})

test('cambiar de periodo no se salta meses cortos ni cruza mal el año', () => {
  assert.equal(shiftPeriod('mes', '2026-01-31', 1), '2026-02-01')
  assert.equal(shiftPeriod('mes', '2026-01-15', -1), '2025-12-01')
  assert.equal(shiftPeriod('semana', '2026-12-06', -1), '2026-11-23')
  assert.equal(shiftPeriod('ano', '2026-05-05', 1), '2027-01-01')
})

test('el filtro de rango incluye los extremos y descarta fechas no válidas', () => {
  const range = periodRange('mes', '2026-12-10')
  assert.equal(inRange('2026-12-01', range), true)
  assert.equal(inRange('2026-12-31T10:00:00', range), true)
  assert.equal(inRange('2027-01-01', range), false)
  assert.equal(inRange('', range), false)
})

test('las etiquetas de periodo están en español', () => {
  assert.equal(periodLabel('semana', '2026-12-04', '2026-12-06'), 'Esta semana')
  assert.equal(
    periodLabel('mes', '2026-12-04', '2026-12-06'),
    'Diciembre de 2026',
  )
  assert.equal(periodLabel('ano', '2026-12-04', '2026-12-06'), '2026')
})

test('la variación se calcula en céntimos y no compara contra cero', () => {
  assert.equal(percentChange(92, 100), -8)
  assert.equal(percentChange(110.1, 100), 10)
  assert.equal(percentChange(50, 0), null)
})

test('los gastos se agrupan por día con Hoy y Ayer y totales exactos', () => {
  const groups = groupExpensesByDay(
    [
      { fecha: '2026-12-05', monto: 0.1 },
      { fecha: '2026-12-06', monto: 42.9 },
      { fecha: '2026-12-06', monto: 13.5 },
      { fecha: '2026-12-05', monto: 0.2 },
      { fecha: '2026-12-04', monto: 18.2 },
      { fecha: '', monto: 5 },
    ],
    '2026-12-06',
  )
  assert.deepEqual(
    groups.map((group) => group.label),
    ['Hoy', 'Ayer', '4 de diciembre'],
  )
  assert.equal(groups[0].total, 56.4)
  assert.equal(groups[1].total, 0.3)
})

test('las categorías se ordenan por importe gastado', () => {
  assert.deepEqual(
    categoriesBySpend([
      { categoria: 'Ocio', monto: 10 },
      { categoria: 'Alimentación', monto: 30 },
      { categoria: 'Ocio', monto: 25 },
      { categoria: '', monto: 1 },
    ]),
    ['Ocio', 'Alimentación', 'Sin categoría'],
  )
})

test('el cambio se cuenta en euros cuando el porcentaje no se entiende', async () => {
  const { describeChange } = await import('../src/lib/expense-periods.js')
  assert.deepEqual(describeChange(92, 100), {
    up: false,
    kind: 'percent',
    percent: 8,
  })
  // 20,03 € → 6.701,88 € sería «▲ 33359 %»: se dice la diferencia.
  assert.deepEqual(describeChange(6701.88, 20.03), {
    up: true,
    kind: 'amount',
    cents: 668185,
  })
  assert.equal(describeChange(50, 0), null)
})
