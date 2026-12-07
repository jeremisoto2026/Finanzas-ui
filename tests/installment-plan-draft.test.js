import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInstallmentPlanDraft } from '../src/lib/installment-plan-draft.js'

const form = (patch = {}) => ({
  concepto: 'Móvil',
  montoTotal: '100',
  cuotasTotales: '3',
  cuotasPagadas: '0',
  montoPrimeraCuota: '',
  montoUltimaCuota: '',
  fechaInicio: '2026-01-31',
  frecuenciaPago: 'mensual',
  ...patch,
})

test('calcula el calendario de una compra nueva cuadrando el total en céntimos', () => {
  const draft = buildInstallmentPlanDraft(form())
  assert.equal(draft.error, undefined)
  assert.equal(draft.montoTotal, 100)
  assert.equal(draft.cuotasTotales, 3)
  assert.deepEqual(
    draft.historialCuotas.map((cuota) => [cuota.numero, cuota.fecha]),
    [
      [1, '2026-01-31'],
      [2, '2026-02-28'],
      [3, '2026-03-31'],
    ],
  )
  const totalCents = draft.historialCuotas.reduce(
    (sum, cuota) => sum + Math.round(cuota.monto * 100),
    0,
  )
  assert.equal(totalCents, 10000)
})

test('rechaza datos incompletos o incoherentes con mensajes en español', () => {
  assert.match(
    buildInstallmentPlanDraft(form({ concepto: ' ' })).error,
    /concepto/,
  )
  assert.match(
    buildInstallmentPlanDraft(form({ montoTotal: '0' })).error,
    /mayor que cero/,
  )
  assert.match(
    buildInstallmentPlanDraft(form({ cuotasTotales: '0' })).error,
    /número de cuotas/,
  )
  assert.match(
    buildInstallmentPlanDraft(form({ cuotasPagadas: '5' })).error,
    /entre cero y el total/,
  )
  assert.match(
    buildInstallmentPlanDraft(form({ cuotasPagadas: '1' })).error,
    /cero cuotas pagadas/,
  )
})

test('no deja cambiar cuotas ya pagadas ni el número de cuotas de un plan con pagos', () => {
  const planActual = {
    historialCuotas: [
      {
        numero: 1,
        monto: 33.34,
        fecha: '2026-01-31',
        pagada: true,
        transactionId: 't1',
      },
      { numero: 2, monto: 33.33, fecha: '2026-02-28', pagada: false },
      { numero: 3, monto: 33.33, fecha: '2026-03-31', pagada: false },
    ],
  }
  const same = buildInstallmentPlanDraft(form(), { planActual })
  assert.equal(same.error, undefined)
  assert.equal(same.historialCuotas[0], planActual.historialCuotas[0])

  assert.match(
    buildInstallmentPlanDraft(form({ fechaInicio: '2026-02-01' }), {
      planActual,
    }).error,
    /ya pagada/,
  )
  assert.match(
    buildInstallmentPlanDraft(
      form({ cuotasTotales: '4', montoTotal: '133.34' }),
      {
        planActual: {
          historialCuotas: planActual.historialCuotas.map((cuota) => ({
            ...cuota,
            monto: 33.34,
          })),
        },
      },
    ).error,
    /número de cuotas|ya pagada/,
  )
})
