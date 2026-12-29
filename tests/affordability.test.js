import test from 'node:test'
import assert from 'node:assert/strict'
import {
  averageDailySpendingCents,
  buildAffordabilityBase,
  daysBetween,
  detectPayday,
  evaluatePurchase,
  obligationsBefore,
  savingPlan,
  verdictFor,
} from '../src/lib/affordability.js'

const TODAY = '2026-12-29'

test('detecta el día de cobro a partir de las nóminas', () => {
  const payday = detectPayday(
    [
      {
        categoria: 'Nómina',
        concepto: 'Acme',
        monto: 1850,
        fecha: '2026-12-01',
      },
      {
        categoria: 'Nómina',
        concepto: 'Acme',
        monto: 1800,
        fecha: '2026-11-01',
      },
      { categoria: 'Bizum', concepto: 'Ana', monto: 25, fecha: '2026-12-20' },
    ],
    TODAY,
  )
  assert.equal(payday.dayOfMonth, 1)
  assert.equal(payday.nextDate, '2027-01-01')
  assert.equal(payday.followingDate, '2027-02-01')
  assert.equal(payday.amountCents, 182500)
})

test('si la nómina de este mes ya llegó antes de tiempo, espera a la siguiente', () => {
  const payday = detectPayday(
    [
      { categoria: 'Nómina', monto: 1000, fecha: '2026-12-26' },
      { categoria: 'Nómina', monto: 1000, fecha: '2026-11-28' },
    ],
    '2026-12-27',
  )
  assert.equal(payday.nextDate, '2027-01-28')
})

test('el día 31 se ajusta a meses más cortos', () => {
  const payday = detectPayday(
    [{ categoria: 'Salario', monto: 900, fecha: '2027-01-31' }],
    '2027-02-03',
  )
  assert.equal(payday.nextDate, '2027-02-28')
})

test('sin nóminas no hay día de cobro', () => {
  assert.equal(
    detectPayday(
      [{ categoria: 'Ventas', monto: 40, fecha: '2026-12-10' }],
      TODAY,
    ),
    null,
  )
})

test('el gasto normal no cuenta los pagos fijos ya vinculados', () => {
  const daily = averageDailySpendingCents({
    today: TODAY,
    expenses: [
      { id: 'a', monto: 140, fecha: '2026-12-01' },
      { id: 'b', monto: 140, fecha: '2026-12-20' },
      { id: 'fijo', monto: 350, fecha: '2026-12-05' },
      { id: 'hoy', monto: 999, fecha: TODAY },
    ],
    fixedPayments: [{ id: 'f', historialPagos: [{ transactionId: 'fijo' }] }],
  })
  // 280 € en 28 días (desde el 1 de diciembre) = 10 € al día.
  assert.equal(daily, 1000)
})

test('las obligaciones incluyen pagos fijos, cuotas y deudas antes de la nómina', () => {
  const result = obligationsBefore({
    from: TODAY,
    until: '2027-01-01',
    includeOverdue: true,
    fixedPayments: [
      {
        id: 'f1',
        nombre: 'Alquiler',
        monto: 350,
        frecuencia: 'mensual',
        fechaInicio: '2026-12-30',
        activo: true,
        historialPagos: [],
      },
      {
        id: 'f2',
        nombre: 'Gimnasio',
        monto: 35,
        frecuencia: 'mensual',
        fechaInicio: '2027-01-05',
        activo: true,
        historialPagos: [],
      },
    ],
    installmentPlans: [
      {
        id: 'p1',
        concepto: 'iPhone',
        activo: true,
        historialCuotas: [
          {
            installmentId: 'x1',
            fecha: '2026-12-31',
            monto: 35,
            pagada: false,
          },
          {
            installmentId: 'x2',
            fecha: '2027-01-31',
            monto: 35,
            pagada: false,
          },
        ],
      },
    ],
    debts: [
      {
        direction: 'payable',
        personName: 'Luis',
        outstandingAmount: 45.5,
        dueOn: '2026-12-30',
        status: 'open',
      },
      {
        direction: 'payable',
        personName: 'Pepe',
        outstandingAmount: 300,
        dueOn: null,
        status: 'open',
      },
      {
        direction: 'receivable',
        personName: 'Eva',
        outstandingAmount: 80,
        dueOn: '2026-12-30',
        status: 'open',
      },
    ],
  })
  assert.equal(result.fixedCents, 35000)
  assert.equal(result.installmentCents, 3500)
  assert.equal(result.debtCents, 4550)
  assert.equal(result.totalCents, 43050)
})

const base = buildAffordabilityBase({
  today: TODAY,
  accounts: [
    {
      id: 'a1',
      name: 'BBVA',
      balance: 2431.55,
      currencyCode: 'EUR',
      isActive: true,
    },
    {
      id: 'a2',
      name: 'Revolut',
      balance: 318.2,
      currencyCode: 'EUR',
      isActive: true,
    },
    {
      id: 'a3',
      name: 'Efectivo',
      balance: 60,
      currencyCode: 'EUR',
      isActive: true,
    },
    {
      id: 'a4',
      name: 'Wise',
      balance: 500,
      currencyCode: 'USD',
      isActive: true,
    },
    {
      id: 'a5',
      name: 'Antigua',
      balance: 900,
      currencyCode: 'EUR',
      isActive: false,
    },
  ],
  reservations: [
    { name: 'Vacaciones', amount: 430, status: 'active', currencyCode: 'EUR' },
    { name: 'Liberada', amount: 999, status: 'released', currencyCode: 'EUR' },
  ],
  incomes: [{ categoria: 'Nómina', monto: 1850, fecha: '2026-12-01' }],
  expenses: [{ id: 'e1', monto: 336, fecha: '2026-12-01' }],
  fixedPayments: [
    {
      id: 'f1',
      nombre: 'Alquiler',
      monto: 350,
      frecuencia: 'mensual',
      fechaInicio: '2026-12-30',
      activo: true,
      historialPagos: [],
    },
  ],
  cushionCents: 20000,
})

test('calcula el dinero libre de verdad hasta la nómina', () => {
  assert.equal(base.horizon, '2027-01-01')
  assert.equal(base.days, 3)
  assert.equal(base.balanceCents, 280975)
  assert.equal(base.reservedCents, 43000)
  assert.equal(base.dailyCents, 1200)
  assert.equal(base.normalCents, 3600)
  // 2809,75 − 350 alquiler − 430 reservas − 36 gasto normal − 200 colchón
  assert.equal(base.freeCents, 179375)
  // En enero: + nómina − alquiler de enero − 31 días de gasto normal.
  assert.equal(base.nextPeriod.freeCents, 179375 + 185000 - 35000 - 31 * 1200)
})

test('sin nómina el horizonte es fin de mes', () => {
  const plain = buildAffordabilityBase({
    today: '2026-12-10',
    accounts: [{ balance: 100 }],
  })
  assert.equal(plain.horizon, '2027-01-01')
  assert.equal(plain.byPayday, false)
  assert.equal(plain.days, 22)
})

test('veredictos según el margen que queda', () => {
  assert.equal(verdictFor(-1, 100000), 'no')
  assert.equal(verdictFor(15000, 100000), 'justo')
  assert.equal(verdictFor(50000, 100000), 'bien')
  assert.equal(verdictFor(9000, 10000), 'justo')
})

test('una compra pequeña no ofrece alternativas', () => {
  const result = evaluatePurchase(base, 30000)
  assert.equal(result.verdict, 'bien')
  assert.equal(result.remainingCents, 149375)
  assert.deepEqual(result.options, [])
})

test('una compra grande ofrece esperar, plazos, reservas y un plan de ahorro', () => {
  const result = evaluatePurchase(base, 200000, { installments: 6 })
  assert.equal(result.verdict, 'no')
  assert.equal(result.remainingCents, -20625)
  const kinds = result.options.map((option) => option.kind)
  assert.deepEqual(kinds, ['wait', 'installments', 'reserves'])
  const plazos = result.options[1]
  assert.equal(plazos.installmentCents, 33334)
  assert.equal(plazos.remainingCents, 179375 - 33334)
  assert.equal(result.options[2].remainingCents, 179375 + 43000 - 200000)
  assert.deepEqual(result.plans[0], {
    months: 3,
    monthlyCents: 67000,
    targetDate: '2027-03-31',
  })
})

test('plan de ahorro redondea a 10 € hacia arriba', () => {
  assert.equal(savingPlan(160000, TODAY, 6).monthlyCents, 27000)
  assert.equal(daysBetween('2026-12-29', '2027-01-01'), 3)
})
