import test from 'node:test'
import assert from 'node:assert/strict'
import { calculatePlanningSummary } from '../src/lib/planning-summary.js'

test('calcula pagos fijos, cuotas pendientes y presupuesto del próximo mes', () => {
  const result = calculatePlanningSummary({
    today: new Date(2026, 11, 15),
    pagosFijos: [
      { activo: true, monto: 100, frecuencia: 'mensual' },
      { activo: false, monto: 80, frecuencia: 'mensual' },
    ],
    comprasCuotas: [
      {
        activo: true,
        concepto: 'Ordenador',
        historialCuotas: [
          { monto: 25, fecha: '2027-01-10', pagada: false },
          {
            monto: 50,
            fecha: '2026-12-10',
            pagada: true,
            transactionId: 'expense-1',
          },
          { monto: 15, fecha: '2026-12-20', pagada: true },
        ],
      },
      {
        activo: false,
        concepto: 'Móvil',
        historialCuotas: [{ monto: 90, fecha: '2027-01-20', pagada: false }],
      },
    ],
    presupuestos: [
      { month: '2027-01', amount: 300 },
      { month: '2026-12', amount: 150 },
    ],
  })

  assert.equal(result.totalPagosMensuales, 100)
  assert.equal(result.totalCuotasActivas, 1)
  assert.equal(result.totalCuotasPendientes, 115)
  assert.equal(result.totalCuotasPagadas, 2)
  assert.equal(result.cuotasPagadasSinMovimiento, 1)
  assert.equal(result.totalCuotasTotales, 4)
  assert.equal(result.porcentajeCuotasPagadas, 50)
  assert.equal(result.mesProximo, '2027-01')
  assert.equal(result.totalCuotasProximoMes, 115)
  assert.equal(result.totalPresupuestoMesProximo, 300)
})

test('no inventa importes cuando no hay elementos de planificación', () => {
  const result = calculatePlanningSummary({
    today: new Date(2026, 11, 15),
  })

  assert.equal(result.totalPagosMensuales, 0)
  assert.equal(result.totalCuotasPendientes, 0)
  assert.equal(result.totalPresupuestoMesProximo, 0)
  assert.deepEqual(result.cuotasPendientes, [])
})

test('las cuotas pagadas antes de registrar la compra no piden revisión', () => {
  const result = calculatePlanningSummary({
    today: new Date(2026, 11, 15),
    comprasCuotas: [
      {
        activo: true,
        concepto: 'Sofá',
        historialCuotas: [
          {
            monto: 50,
            fecha: '2026-10-01',
            pagada: true,
            notas: 'Pagada antes de registrar la compra',
          },
          { monto: 50, fecha: '2026-11-01', pagada: true },
          { monto: 50, fecha: '2027-01-01', pagada: false },
        ],
      },
    ],
  })
  assert.equal(result.totalCuotasPagadas, 2)
  assert.equal(result.cuotasPagadasSinMovimiento, 1)
})
