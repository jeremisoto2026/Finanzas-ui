import test from 'node:test'
import assert from 'node:assert/strict'
import { detectRecurringCharges } from '../src/lib/recurring-detection.js'
import { detectSpendingAnomalies } from '../src/lib/spending-anomalies.js'
import { parseQuickEntry } from '../src/lib/quick-entry-parser.js'
import {
  importIdempotencyKey,
  markLikelyDuplicates,
  parseAmountCell,
  parseDateCell,
  readBankStatement,
} from '../src/lib/csv-import.js'

const TODAY = '2026-12-07'

function expense(id, concepto, monto, fecha, extra = {}) {
  return { id, concepto, monto, fecha, categoria: 'Ocio', ...extra }
}

test('detecta una suscripción mensual que no es pago fijo', () => {
  const expenses = [
    expense('1', 'NETFLIX.COM 123456', 12.99, '2026-09-05'),
    expense('2', 'NETFLIX.COM 223456', 12.99, '2026-10-05'),
    expense('3', 'Netflix.com', 12.99, '2026-11-05'),
    expense('4', 'Mercadona', 40, '2026-11-05'),
    expense('5', 'Mercadona', 12, '2026-11-20'),
  ]
  const [found, ...rest] = detectRecurringCharges(expenses, { today: TODAY })
  assert.equal(rest.length, 0)
  assert.equal(found.frecuencia, 'mensual')
  assert.equal(found.monto, 12.99)
  assert.equal(found.ocurrencias, 3)
  assert.equal(found.proximaFecha, '2026-12-05')
})

test('no propone lo que ya es pago fijo, lo descartado ni lo que dejó de cobrarse', () => {
  const expenses = [
    expense('1', 'Spotify', 10.99, '2026-09-10'),
    expense('2', 'Spotify', 10.99, '2026-10-10'),
    expense('3', 'Spotify', 10.99, '2026-11-10'),
    expense('4', 'Gym Basic', 29.99, '2026-09-01'),
    expense('5', 'Gym Basic', 29.99, '2026-10-01'),
    expense('6', 'Gym Basic', 29.99, '2026-11-01'),
    expense('7', 'Viejo', 5, '2026-01-01'),
    expense('8', 'Viejo', 5, '2026-02-01'),
    expense('9', 'Viejo', 5, '2026-03-01'),
  ]
  assert.deepEqual(
    detectRecurringCharges(expenses, {
      today: TODAY,
      existing: [
        { nombre: 'Spotify Premium', monto: 10.99, frecuencia: 'mensual' },
        { nombre: 'Gimnasio', monto: 29.99, frecuencia: 'mensual' },
      ],
    }),
    [],
  )
  const dismissed = detectRecurringCharges(expenses.slice(0, 3), {
    today: TODAY,
    dismissed: ['SPOTIFY'],
  })
  assert.deepEqual(dismissed, [])
})

test('importes muy distintos no cuentan como suscripción', () => {
  const expenses = [
    expense('1', 'Amazon', 12, '2026-09-05'),
    expense('2', 'Amazon', 80, '2026-10-05'),
    expense('3', 'Amazon', 33, '2026-11-05'),
  ]
  assert.deepEqual(detectRecurringCharges(expenses, { today: TODAY }), [])
})

test('avisa de cargos duplicados y de gastos fuera de lo normal', () => {
  const history = Array.from({ length: 6 }, (_, index) =>
    expense(
      `h${index}`,
      `Cena ${index}`,
      20 + index,
      `2026-${String(index + 6).padStart(2, '0')}-10`,
      {
        categoria: 'Restaurantes',
      },
    ),
  )
  const expenses = [
    ...history,
    expense('d1', 'Amazon Marketplace', 49.9, '2026-12-01'),
    expense('d2', 'AMAZON MARKETPLACE', 49.9, '2026-12-02'),
    expense('c1', 'Café', 2, '2026-12-03'),
    expense('c2', 'Café', 2, '2026-12-03'),
    expense('big', 'Restaurante caro', 180, '2026-12-05', {
      categoria: 'Restaurantes',
    }),
  ]
  const alerts = detectSpendingAnomalies(expenses, { today: TODAY })
  assert.deepEqual(
    alerts.map((alert) => alert.id),
    ['unusual:big', 'duplicate:d1:d2'],
  )
  assert.equal(alerts[0].habitual, 22.5)
  assert.equal(alerts[0].veces, 8)
  assert.deepEqual(
    detectSpendingAnomalies(expenses, {
      today: TODAY,
      dismissed: ['unusual:big', 'duplicate:d1:d2'],
    }),
    [],
  )
})

test('alta rápida: entiende importe, fecha, cuenta y categoría', () => {
  const accounts = [
    { id: 'rev', name: 'Revolut' },
    { id: 'cash', name: 'Cartera', accountType: 'cash' },
    { id: 'bbva', name: 'Nómina', institution: 'BBVA' },
    { id: 'old', name: 'ING', isActive: false },
  ]
  const categories = [
    'Alimentación',
    'Restaurantes',
    'Transporte',
    'Otros gastos',
  ]
  const parse = (text) =>
    parseQuickEntry(text, { today: TODAY, accounts, categories })

  assert.deepEqual(parse('15 € café ayer en Revolut'), {
    monto: 15,
    concepto: 'Café',
    fecha: '2026-12-06',
    cuentaId: 'rev',
    categoria: 'Restaurantes',
    metodo: null,
  })
  assert.deepEqual(parse('Mercadona 45,30 hoy con BBVA'), {
    monto: 45.3,
    concepto: 'Mercadona',
    fecha: '2026-12-07',
    cuentaId: 'bbva',
    categoria: 'Alimentación',
    metodo: null,
  })
  const cena = parse('cena 1.234,50 euros 12/11 en efectivo')
  assert.equal(cena.monto, 1234.5)
  assert.equal(cena.fecha, '2026-11-12')
  assert.equal(cena.cuentaId, 'cash')
  assert.equal(parse('taxi 12.5 antes de ayer').fecha, '2026-12-05')
  assert.equal(parse('el viernes cine 9€').fecha, '2026-12-04')
  assert.equal(parse('20/12 regalo 30€').fecha, '2025-12-20')
  assert.equal(parse('ING 10€ algo').cuentaId, null)
  assert.equal(parse('').monto, null)
})

test('CSV: importes y fechas en formatos de bancos', () => {
  assert.equal(parseAmountCell('1.234,56'), 1234.56)
  assert.equal(parseAmountCell('-12,30 €'), -12.3)
  assert.equal(parseAmountCell('1,234.56'), 1234.56)
  assert.equal(parseAmountCell('(5,00)'), -5)
  assert.equal(parseAmountCell('12,30-'), -12.3)
  assert.equal(parseAmountCell('-12.5'), -12.5)
  assert.equal(parseAmountCell('abc'), null)
  assert.equal(parseDateCell('31/12/2026'), '2026-12-31')
  assert.equal(parseDateCell('01-02-26'), '2026-02-01')
  assert.equal(parseDateCell('2026-12-31 10:20:00'), '2026-12-31')
  assert.equal(parseDateCell('31/02/2026'), null)
})

test('CSV de banco español con preámbulo y separador punto y coma', () => {
  const csv = [
    'Cuenta;ES00 0000 0000 0000',
    '',
    'Fecha operación;Fecha valor;Concepto;Importe;Saldo',
    '05/12/2026;05/12/2026;COMPRA MERCADONA;-45,30;1.200,00',
    '04/12/2026;04/12/2026;NOMINA EMPRESA;1.500,00;1.245,30',
    '04/12/2026;04/12/2026;"CAFE ""LA ESQUINA""";-2,00;-254,70',
    '04/12/2026;04/12/2026;"CAFE ""LA ESQUINA""";-2,00;-252,70',
    'mal;;;;',
  ].join('\r\n')
  const result = readBankStatement(csv)
  assert.equal(result.ok, true)
  assert.equal(result.skipped, 1)
  assert.deepEqual(
    result.rows.map(({ fecha, concepto, monto, tipo }) => ({
      fecha,
      concepto,
      monto,
      tipo,
    })),
    [
      {
        fecha: '2026-12-05',
        concepto: 'COMPRA MERCADONA',
        monto: 45.3,
        tipo: 'gasto',
      },
      {
        fecha: '2026-12-04',
        concepto: 'NOMINA EMPRESA',
        monto: 1500,
        tipo: 'ingreso',
      },
      {
        fecha: '2026-12-04',
        concepto: 'CAFE "LA ESQUINA"',
        monto: 2,
        tipo: 'gasto',
      },
      {
        fecha: '2026-12-04',
        concepto: 'CAFE "LA ESQUINA"',
        monto: 2,
        tipo: 'gasto',
      },
    ],
  )
  const keys = result.rows.map((row) => importIdempotencyKey(row, 'acc-1'))
  assert.equal(new Set(keys).size, 4)
  assert.match(keys[0], /^csv:[0-9a-f]{16}$/)
  // Mismo archivo, misma clave: el servidor rechaza la segunda importación.
  assert.equal(
    importIdempotencyKey(readBankStatement(csv).rows[0], 'acc-1'),
    keys[0],
  )
  assert.notEqual(importIdempotencyKey(result.rows[0], 'acc-2'), keys[0])
})

test('CSV estilo Revolut con columnas de cargo/abono y estados', () => {
  const revolut = [
    'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance',
    'CARD_PAYMENT,Current,2026-12-01 10:00:00,2026-12-02 09:00:00,Spotify,-10.99,0.00,EUR,COMPLETED,100',
    'CARD_PAYMENT,Current,2026-12-03 10:00:00,,Tienda,-5.00,0.00,EUR,REVERTED,100',
    'TOPUP,Current,2026-12-04 10:00:00,2026-12-04 10:00:00,Top-up,50.00,0.00,GBP,COMPLETED,150',
  ].join('\n')
  const result = readBankStatement(revolut)
  assert.equal(result.rows.length, 2)
  assert.equal(result.rows[0].fecha, '2026-12-01')
  assert.equal(result.rows[0].monto, 10.99)
  assert.equal(result.rows[1].moneda, 'GBP')

  const split = readBankStatement(
    'Fecha,Descripción,Cargo,Abono\n02/12/2026,Luz,"60,10",\n03/12/2026,Bizum,,"20,00"\n',
  )
  assert.deepEqual(
    split.rows.map((row) => [row.tipo, row.monto]),
    [
      ['gasto', 60.1],
      ['ingreso', 20],
    ],
  )
  assert.equal(readBankStatement('hola,adios\n1,2').ok, false)
})

test('CSV: marca como posible duplicado lo que ya está registrado', () => {
  const rows = readBankStatement(
    'Fecha;Concepto;Importe\n05/12/2026;Mercadona;-45,30\n05/12/2026;Mercadona;-45,30\n',
  ).rows
  const marked = markLikelyDuplicates(rows, {
    accountId: 'a1',
    expenses: [
      { fecha: '2026-12-05', monto: 45.3, cuentaId: 'a1' },
      { fecha: '2026-12-05', monto: 45.3, cuentaId: 'otra' },
    ],
  })
  assert.deepEqual(
    marked.map((row) => row.posibleDuplicado),
    [true, false],
  )
})

test('sugiere categoría para conceptos de extracto', async () => {
  const { guessExpenseCategory } =
    await import('../src/lib/quick-entry-parser.js')
  const categories = ['Alimentación', 'Transporte', 'Otros gastos']
  assert.equal(
    guessExpenseCategory('COMPRA MERCADONA VALENCIA', categories),
    'Alimentación',
  )
  assert.equal(guessExpenseCategory('RENFE VIAJEROS', categories), 'Transporte')
  assert.equal(guessExpenseCategory('XYZ', categories), null)
})
