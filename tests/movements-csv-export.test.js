import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildMovementsCsv,
  csvAmount,
  csvCell,
  movementsFileName,
} from '../src/lib/movements-csv-export.js'

test('el CSV de movimientos usa «;», coma decimal y BOM para Excel en español', () => {
  const csv = buildMovementsCsv(
    [
      {
        fecha: '2026-12-05T10:00:00Z',
        concepto: 'Cena; con "amigos"',
        categoria: 'Restaurantes',
        cuenta: 'BBVA',
        metodo: 'Tarjeta',
        monto: 1234.5,
      },
    ],
    'expense',
  )
  assert.ok(csv.startsWith('﻿'))
  const [header, row] = csv.slice(1).split('\r\n')
  assert.equal(
    header,
    'Fecha;Concepto;Categoría;Cuenta;Método;Importe pagado (€)',
  )
  assert.equal(
    row,
    '2026-12-05;"Cena; con ""amigos""";Restaurantes;BBVA;Tarjeta;1234,50',
  )
  assert.match(buildMovementsCsv([], 'income'), /Importe recibido \(€\)$/)
})

test('los importes se calculan en céntimos sin errores de coma flotante', () => {
  assert.equal(csvAmount(0.1 + 0.2), '0,30')
  assert.equal(csvAmount('24.01'), '24,01')
  assert.equal(csvAmount(-1.4), '-1,40')
  assert.equal(csvAmount(null), '0,00')
})

test('las celdas que parecen fórmulas se neutralizan', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`)
  assert.equal(csvCell('@SUM(A1)'), "'@SUM(A1)")
  assert.equal(csvCell(undefined), '')
})

test('el nombre del archivo es válido para el plugin de Android', () => {
  assert.equal(
    movementsFileName('expense', { start: '2026-12-01', end: '2026-12-31' }),
    'finanzas_gastos_2026-12-01_2026-12-31.csv',
  )
  assert.equal(
    movementsFileName('income', { start: '2026-12-07', end: '2026-12-07' }),
    'finanzas_ingresos_2026-12-07.csv',
  )
  assert.match(movementsFileName('income', null), /^[A-Za-z0-9._-]{1,120}$/)
})
