import test from 'node:test'
import assert from 'node:assert/strict'
import {
  findAmounts,
  groupTextItemsIntoLines,
  readLeadingDate,
  readPdfStatementLines,
} from '../src/lib/pdf-statement.js'

const lines = (texts) => texts.map((text) => ({ page: 1, text }))

test('readLeadingDate entiende formatos españoles e ingleses', () => {
  assert.equal(readLeadingDate('03/12/2026 COMPRA').fecha, '2026-12-03')
  assert.equal(readLeadingDate('3-12-26 X').fecha, '2026-12-03')
  assert.equal(readLeadingDate('2026-12-03 X').fecha, '2026-12-03')
  assert.equal(readLeadingDate('3 dic 2026 Mercadona').fecha, '2026-12-03')
  assert.equal(readLeadingDate('3 de diciembre de 2026 X').fecha, '2026-12-03')
  assert.equal(readLeadingDate('Dec 3, 2026 Card payment').fecha, '2026-12-03')
  assert.equal(readLeadingDate('5 nov Bizum', 2026).fecha, '2026-11-05')
  assert.equal(readLeadingDate('31/02/2026 X'), null)
  assert.equal(readLeadingDate('COMPRA 03/12/2026'), null)
})

test('findAmounts lee signos, miles y decimales', () => {
  const values = (text) =>
    findAmounts(text).map((a) => (a.negative ? -a.cents : a.cents))
  assert.deepEqual(values('MERCADONA -12,95 1.234,56'), [-1295, 123456])
  assert.deepEqual(values('Card payment €12.95 £0.00'), [1295, 0])
  assert.deepEqual(values('Nomina 1,234.56 EUR'), [123456])
  assert.deepEqual(values('Recibo 40,00- 300,00'), [-4000, 30000])
  assert.deepEqual(values('TARJETA 1234 sin importe'), [])
})

test('BBVA: fecha operación, fecha valor, importe con signo y saldo', () => {
  const result = readPdfStatementLines(
    lines([
      'Extracto de movimientos BBVA diciembre 2026',
      'F.Operación  F.Valor  Concepto  Importe  Saldo',
      'Saldo anterior  1.000,00',
      '01/12/2026  01/12/2026  COMPRA MERCADONA  -12,95  987,05',
      '02/12/2026  02/12/2026  NOMINA ACME SL  1.850,00  2.837,05',
      '03/12/2026  03/12/2026  RECIBO LUZ  -45,10  2.791,95',
      'Saldo final  2.791,95',
    ]),
  )
  assert.equal(result.ok, true)
  assert.deepEqual(
    result.rows.map((r) => [
      r.fecha,
      r.concepto,
      r.monto,
      r.tipo,
      r.tipoDudoso,
    ]),
    [
      ['2026-12-01', 'COMPRA MERCADONA', 12.95, 'gasto', false],
      ['2026-12-02', 'NOMINA ACME SL', 1850, 'ingreso', false],
      ['2026-12-03', 'RECIBO LUZ', 45.1, 'gasto', false],
    ],
  )
})

test('Revolut: importes sin signo se deducen con el saldo', () => {
  const result = readPdfStatementLines(
    lines([
      'Date  Description  Money out  Money in  Balance',
      'Dec 1, 2026  Card payment Lidl  20.00  80.00',
      'Dec 2, 2026  Top-up by Bank  100.00  180.00',
      'Dec 3, 2026  Bizum from Ana  15.00  195.00',
    ]),
  )
  assert.deepEqual(
    result.rows.map((r) => [r.tipo, r.monto, r.tipoDudoso]),
    [
      ['gasto', 20, true],
      ['ingreso', 100, false],
      ['ingreso', 15, false],
    ],
  )
})

test('orden de más reciente a más antiguo también se deduce', () => {
  const result = readPdfStatementLines(
    lines([
      '05/12/2026  TRANSFERENCIA RECIBIDA  50,00  150,00',
      '04/12/2026  COMPRA FARMACIA  10,00  100,00',
      '03/12/2026  COMPRA LIBRERIA  5,00  110,00',
    ]),
  )
  assert.deepEqual(
    result.rows.map((r) => r.tipo),
    ['ingreso', 'gasto', 'gasto'],
  )
})

test('una línea siguiente sin fecha ni importe completa el concepto', () => {
  const result = readPdfStatementLines(
    lines([
      '10/12/2026  TRANSFERENCIA INMEDIATA  -30,00  70,00',
      'A FAVOR DE JUAN',
      'Página 1 de 2',
    ]),
  )
  assert.equal(
    result.rows[0].concepto,
    'TRANSFERENCIA INMEDIATA A FAVOR DE JUAN',
  )
})

test('sin movimientos devuelve un error claro', () => {
  const result = readPdfStatementLines(
    lines(['Documento escaneado', 'Sin texto']),
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /escaneada/)
})

test('reimportar el mismo PDF da las mismas huellas', () => {
  const input = lines([
    '01/12/2026  CAFE  -1,40  98,60',
    '01/12/2026  CAFE  -1,40  97,20',
  ])
  const a = readPdfStatementLines(input).rows.map((r) => r.fingerprint)
  const b = readPdfStatementLines(input).rows.map((r) => r.fingerprint)
  assert.deepEqual(a, b)
  assert.notEqual(a[0], a[1])
})

test('groupTextItemsIntoLines une fragmentos por altura y orden', () => {
  const item = (str, x, y) => ({
    str,
    transform: [1, 0, 0, 1, x, y],
    height: 10,
  })
  const result = groupTextItemsIntoLines([
    [
      item('-12,95', 300, 700),
      item('01/12/2026', 10, 701),
      item('MERCADONA', 100, 699),
      item('Saldo', 10, 650),
    ],
  ])
  assert.deepEqual(
    result.map((line) => line.text),
    ['01/12/2026  MERCADONA  -12,95', 'Saldo'],
  )
})

test('BBVA mensual: fechas sin año, comercio en la línea de la tarjeta y cajero', () => {
  const result = readPdfStatementLines(
    lines([
      'EXTRACTO MENSUAL DE CUENTAS PERSONALES',
      'EXTRACTO DE NOVIEMBRE 2026  Fecha de emisión:  01/12/2026',
      'IBAN  ES00  2085  0000  0000  0000 0000  BIC:  HOJA  001',
      'F.Oper.  F.Valor  Concepto  Importe  Saldo',
      'SALDO ANTERIOR - - - - - - - - -  10,00',
      '02/11  31/10  PAGO CON TARJETA EN SUPERMERCADOS  -2,50  7,50',
      '4000123412341234 MERCADONA CENTRO  VALENCIA  ES',
      '03/11  03/11  BIZUM  25,00  32,50',
      'RECIBIDO: Sin concepto',
      '09/11  08/11  INGRESO EN EFECTIVO  100,00  132,50',
      '4000123412341234 01826517 999',
      'Todos los importes de este extracto se expresan en:  SALDO A SU FAVOR',
      'EURO  132,50',
    ]),
  )
  assert.equal(result.ok, true)
  assert.deepEqual(
    result.rows.map((row) => [row.fecha, row.tipo, row.monto, row.concepto]),
    [
      ['2026-11-02', 'gasto', 2.5, 'MERCADONA CENTRO VALENCIA'],
      ['2026-11-03', 'ingreso', 25, 'BIZUM RECIBIDO: Sin concepto'],
      ['2026-11-09', 'ingreso', 100, 'INGRESO EN EFECTIVO'],
    ],
  )
  assert.equal(result.dudosos, 0)
  assert.equal(readLeadingDate('02/11  31/10  BIZUM', 2026).fecha, '2026-11-02')
  assert.equal(readLeadingDate('02/11 BIZUM'), null)
})
