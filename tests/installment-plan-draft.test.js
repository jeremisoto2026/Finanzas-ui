import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PAID_BEFORE_TRACKING_NOTE,
  buildInstallmentPlanDraft,
  summarizeInstallmentPlan,
} from '../src/lib/installment-plan-draft.js'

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
    /Concepto/,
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
})

const planConPrimeraPagada = () => ({
  historialCuotas: [
    {
      numero: 1,
      monto: 33.34,
      fecha: '2026-01-31',
      pagada: true,
      fechaPago: '2026-01-31',
      transactionId: 't1',
    },
    { numero: 2, monto: 33.33, fecha: '2026-02-28', pagada: false },
    { numero: 3, monto: 33.33, fecha: '2026-03-31', pagada: false },
  ],
})

test('al editar conserva las cuotas pagadas y reparte el resto entre las pendientes', () => {
  const planActual = planConPrimeraPagada()
  const same = buildInstallmentPlanDraft(form(), { planActual })
  assert.equal(same.error, undefined)
  assert.equal(same.historialCuotas[0], planActual.historialCuotas[0])

  // Subir el total a 120 € solo cambia las cuotas pendientes.
  const mas = buildInstallmentPlanDraft(form({ montoTotal: '120' }), {
    planActual,
  })
  assert.equal(mas.error, undefined)
  assert.deepEqual(
    mas.historialCuotas.map((cuota) => cuota.monto),
    [33.34, 43.33, 43.33],
  )
  assert.equal(mas.montoTotal, 120)

  // Alargar el plan a 5 cuotas también se permite.
  const largo = buildInstallmentPlanDraft(
    form({ cuotasTotales: '5', montoTotal: '100' }),
    { planActual },
  )
  assert.equal(largo.error, undefined)
  assert.equal(largo.historialCuotas.length, 5)
  assert.equal(largo.historialCuotas[0], planActual.historialCuotas[0])
  assert.equal(
    largo.historialCuotas.reduce(
      (sum, c) => sum + Math.round(c.monto * 100),
      0,
    ),
    10000,
  )

  // No se puede dejar el total por debajo de lo ya pagado.
  assert.match(
    buildInstallmentPlanDraft(form({ montoTotal: '30' }), { planActual }).error,
    /cubren el importe total/,
  )
})

test('no deja quitar una cuota que ya está pagada', () => {
  const planActual = {
    historialCuotas: [1, 2, 3].map((numero) => ({
      numero,
      monto: 10,
      fecha: `2026-0${numero}-01`,
      pagada: numero === 3,
      fechaPago: numero === 3 ? '2026-03-01' : null,
    })),
  }
  assert.match(
    buildInstallmentPlanDraft(form({ cuotasTotales: '2' }), { planActual })
      .error,
    /al menos 3 cuotas/,
  )
})

test('calcula el total a partir del importe de cada cuota', () => {
  const draft = buildInstallmentPlanDraft(
    form({
      modoImporte: 'cuota',
      montoTotal: '',
      montoCuota: '49,99',
      cuotasTotales: '12',
    }),
  )
  assert.equal(draft.error, undefined)
  assert.equal(draft.montoTotal, 599.88)
  assert.ok(draft.historialCuotas.every((cuota) => cuota.monto === 49.99))

  const conEntrada = buildInstallmentPlanDraft(
    form({
      modoImporte: 'cuota',
      montoCuota: '50',
      montoPrimeraCuota: '100',
      cuotasTotales: '3',
    }),
  )
  assert.deepEqual(
    conEntrada.historialCuotas.map((cuota) => cuota.monto),
    [100, 50, 50],
  )
  assert.equal(conEntrada.montoTotal, 200)

  assert.match(
    buildInstallmentPlanDraft(form({ modoImporte: 'cuota', montoCuota: '' }))
      .error,
    /cada cuota/,
  )
})

test('acepta importes con coma decimal y valida el precio al contado', () => {
  const draft = buildInstallmentPlanDraft(
    form({ montoTotal: '599,90', precioContado: '549,00' }),
  )
  assert.equal(draft.error, undefined)
  assert.equal(draft.montoTotal, 599.9)
  assert.equal(draft.precioContado, 549)
  assert.match(
    buildInstallmentPlanDraft(form({ precioContado: 'abc' })).error,
    /precio al contado/,
  )
  assert.equal(buildInstallmentPlanDraft(form()).precioContado, null)
})

test('al crear marca como pagadas las cuotas que ya vencieron, sin movimiento', () => {
  const draft = buildInstallmentPlanDraft(form({ cuotasPagadas: '2' }), {
    today: '2026-03-01',
  })
  assert.equal(draft.error, undefined)
  assert.deepEqual(
    draft.historialCuotas.map((cuota) => [cuota.pagada, cuota.fechaPago]),
    [
      [true, '2026-01-31'],
      [true, '2026-02-28'],
      [false, undefined],
    ],
  )
  assert.equal(draft.historialCuotas[0].notas, PAID_BEFORE_TRACKING_NOTE)
  assert.equal(draft.historialCuotas[0].transactionId, undefined)

  assert.match(
    buildInstallmentPlanDraft(form({ cuotasPagadas: '3' }), {
      today: '2026-03-01',
    }).error,
    /todavía no ha llegado/,
  )
})

test('resume la compra: próxima cuota, vencidas, lo que falta y el coste de financiación', () => {
  const compra = {
    montoTotal: 120,
    precioContado: 100,
    historialCuotas: [
      { numero: 1, monto: 40, fecha: '2026-01-10', pagada: true },
      { numero: 2, monto: 40, fecha: '2026-02-10', pagada: false },
      { numero: 3, monto: 40, fecha: '2026-03-10', pagada: false },
    ],
  }
  const resumen = summarizeInstallmentPlan(compra, '2026-02-20')
  assert.equal(resumen.pagadas, 1)
  assert.equal(resumen.proxima.numero, 2)
  assert.equal(resumen.vencidas, 1)
  assert.equal(resumen.importeVencido, 40)
  assert.equal(resumen.restante, 80)
  assert.equal(resumen.pagado, 40)
  assert.equal(resumen.fechaFin, '2026-03-10')
  assert.equal(resumen.terminada, false)
  assert.equal(resumen.costeFinanciacion, 20)
  assert.equal(resumen.porcentajeFinanciacion, 20)

  const terminada = summarizeInstallmentPlan({
    montoTotal: 10,
    historialCuotas: [
      { numero: 1, monto: 10, fecha: '2026-01-01', pagada: true },
    ],
  })
  assert.equal(terminada.terminada, true)
  assert.equal(terminada.proxima, null)
  assert.equal(terminada.costeFinanciacion, null)
})
