import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildUpcomingPayments,
  daysBetween,
  describeDueDate,
} from '../src/lib/upcoming-payments.js'

test('cuenta días entre fechas, también cruzando de año', () => {
  assert.equal(daysBetween('2026-12-22', '2027-01-03'), 12)
  assert.equal(daysBetween('2026-12-22', '2026-12-19'), -3)
  assert.equal(describeDueDate(0), 'Hoy')
  assert.equal(describeDueDate(1), 'Mañana')
  assert.equal(describeDueDate(-3), 'Hace 3 días')
  assert.equal(describeDueDate(12), 'En 12 días')
})

test('junta pagos fijos y cuotas de los próximos 30 días, lo vencido primero', () => {
  const result = buildUpcomingPayments({
    today: '2026-12-22',
    pagosFijos: [
      {
        id: 'a',
        nombre: 'Alquiler',
        monto: 350,
        activo: true,
        fechaInicio: '2026-12-26',
      },
      {
        id: 'b',
        nombre: 'Gimnasio',
        monto: 35.5,
        activo: true,
        fechaInicio: '2027-02-03',
      },
      {
        id: 'c',
        nombre: 'Pausado',
        monto: 9,
        activo: false,
        fechaInicio: '2026-12-23',
      },
      {
        id: 'd',
        nombre: 'Pagado',
        monto: 9,
        activo: true,
        fechaInicio: '2026-12-23',
        pagadoPeriodo: true,
      },
    ],
    comprasCuotas: [
      {
        id: 'm',
        concepto: 'Móvil',
        activo: true,
        cuotasTotales: 12,
        historialCuotas: [
          { numero: 4, fecha: '2027-01-19', monto: 35, pagada: false },
          { numero: 3, fecha: '2026-12-19', monto: 35, pagada: false },
          { numero: 2, fecha: '2026-11-19', monto: 35, pagada: true },
        ],
      },
    ],
  })
  assert.deepEqual(
    result.items.map((item) => [
      item.name,
      item.date,
      item.daysUntil,
      item.overdue,
    ]),
    [
      ['Móvil', '2026-12-19', -3, true],
      ['Alquiler', '2026-12-26', 4, false],
    ],
  )
  assert.equal(result.items[0].detail, 'Cuota 3 de 12')
  assert.equal(result.totalCents, 38500)
  assert.equal(result.overdueCents, 3500)
  assert.equal(result.overdueCount, 1)
})
