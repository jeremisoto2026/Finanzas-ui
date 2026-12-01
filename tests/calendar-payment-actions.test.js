import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCalendarEvents } from '../src/lib/calendar-events.js'

const monthStart = new Date(2026, 11, 1)
const monthEnd = new Date(2026, 11, 31)

test('el calendario conserva los pagos fijos ya registrados y sus datos de trazabilidad', () => {
  const events = buildCalendarEvents([
    {
      id: 'fixed-1',
      nombre: 'Alquiler',
      monto: 385,
      frecuencia: 'mensual',
      fechaInicio: '2027-01-01',
      activo: true,
      historialPagos: [{
        id: 'record-1',
        periodo: '2026-12-01',
        vencimiento: '2026-12-01',
        fechaPago: '2026-12-01',
        monto: 385,
        transactionId: 'tx-fixed-1',
        cuenta: 'BBVA',
      }],
    },
  ], [], [], monthStart, monthEnd)

  assert.equal(events.length, 1)
  assert.equal(events[0].status, 'paid')
  assert.equal(events[0].fixedPaymentId, 'fixed-1')
  assert.equal(events[0].periodKey, '2026-12-01')
  assert.equal(events[0].transactionId, 'tx-fixed-1')
  assert.match(events[0].detail, /BBVA/)
})

test('solo el siguiente vencimiento fijo permite registrar el pago desde el calendario', () => {
  const events = buildCalendarEvents([
    {
      id: 'fixed-2',
      nombre: 'Internet',
      monto: 32,
      frecuencia: 'mensual',
      fechaInicio: '2026-12-05',
      activo: true,
      periodoBloqueado: false,
      historialPagos: [],
    },
  ], [], [], monthStart, monthEnd)

  const due = events.find((event) => event.fixedPaymentId === 'fixed-2' && event.date === '2026-12-05')
  assert.ok(due)
  assert.equal(due.canPay, true)
  assert.equal(due.periodKey, '2026-12-05')
})

test('las cuotas identifican el plan y la cuota, y evitan duplicar el gasto vinculado', () => {
  const events = buildCalendarEvents([], [{
    id: 'plan-1',
    concepto: 'Móvil',
    activo: true,
    historialCuotas: [
      { installmentId: 'inst-1', numero: 1, monto: 40, fecha: '2026-12-03', pagada: true, transactionId: 'tx-inst-1' },
      { installmentId: 'inst-2', numero: 2, monto: 40, fecha: '2026-12-15', pagada: false, transactionId: null },
    ],
  }], [
    { id: 'tx-inst-1', fecha: '2026-12-03', concepto: 'Móvil · Cuota 1/2', monto: 40 },
    { id: 'other-expense', fecha: '2026-12-03', concepto: 'Compra supermercado', monto: 25 },
  ], monthStart, monthEnd)

  assert.equal(events.filter((event) => event.transactionId === 'tx-inst-1').length, 1)
  const pending = events.find((event) => event.installmentId === 'inst-2')
  assert.ok(pending)
  assert.equal(pending.planId, 'plan-1')
  assert.equal(pending.canPay, true)
  assert.equal(pending.status, 'planned')
  assert.ok(events.some((event) => event.id === 'expense-other-expense'))
})

test('una cuota marcada como pagada sin movimiento permite completar el registro', () => {
  const events = buildCalendarEvents([], [{
    id: 'plan-2',
    concepto: 'Ordenador',
    activo: false,
    historialCuotas: [{
      installmentId: 'inst-unlinked',
      numero: 1,
      monto: 100,
      fecha: '2026-12-08',
      pagada: true,
      transactionId: null,
    }],
  }], [], monthStart, monthEnd)

  assert.equal(events.length, 1)
  assert.equal(events[0].status, 'paid')
  assert.equal(events[0].needsLinking, true)
  assert.equal(events[0].canPay, true)
})
