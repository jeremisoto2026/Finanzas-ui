import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeSpokenAmounts,
  parseQuickEntries,
} from '../src/lib/quick-entries.js'

const context = {
  today: '2026-12-09',
  accounts: [
    { id: 'bbva', name: 'Cuenta principal', institution: 'BBVA' },
    { id: 'rev', name: 'Revolut', institution: 'Revolut' },
  ],
  categories: ['Alimentación', 'Restaurantes', 'Transporte', 'Otros'],
}

test('los importes dictados se leen como decimales', () => {
  assert.equal(normalizeSpokenAmounts('3 con 50 de café'), '3,50 de café')
  assert.equal(normalizeSpokenAmounts('12 euros con 5'), '12,05 €')
  assert.equal(normalizeSpokenAmounts('7 euros 20 céntimos'), '7,20 €')
})

test('una frase con dos gastos da dos gastos con fecha y cuenta repartidas', () => {
  const entries = parseQuickEntries(
    'ayer 15 en Mercadona y 3,50 de café con la Revolut',
    context,
  )
  assert.equal(entries.length, 2)
  assert.equal(entries[0].monto, 15)
  assert.equal(entries[0].concepto, 'Mercadona')
  assert.equal(entries[0].categoria, 'Alimentación')
  assert.equal(entries[1].monto, 3.5)
  assert.equal(entries[1].categoria, 'Restaurantes')
  // «ayer» al principio vale para los dos; la cuenta del final también.
  assert.equal(entries[0].fecha, '2026-12-08')
  assert.equal(entries[1].fecha, '2026-12-08')
  assert.equal(entries[0].cuentaId, 'rev')
  assert.equal(entries[1].cuentaId, 'rev')
})

test('un trozo sin importe no se convierte en un gasto aparte', () => {
  const entries = parseQuickEntries('pan y leche 5 euros', context)
  assert.equal(entries.length, 1)
  assert.equal(entries[0].monto, 5)
  assert.match(entries[0].concepto, /pan/i)
})

test('las comas decimales no parten la frase y las de lista sí', () => {
  const entries = parseQuickEntries('gasolina 40, taxi 12,30, cine 9', context)
  assert.deepEqual(
    entries.map((entry) => entry.monto),
    [40, 12.3, 9],
  )
})

test('un solo gasto sigue funcionando como antes', () => {
  const [entry] = parseQuickEntries('12,50 € comida hoy en BBVA', context)
  assert.equal(entry.monto, 12.5)
  assert.equal(entry.fecha, '2026-12-09')
  assert.equal(entry.cuentaId, 'bbva')
})

test('las etiquetas con # se conservan en cada gasto', () => {
  const entries = parseQuickEntries(
    '15 cena #viaje-madrid y 4 taxi #Viaje-Madrid',
    context,
  )
  assert.deepEqual(
    entries.map((entry) => [entry.concepto, entry.monto]),
    [
      ['Cena #viaje-madrid', 15],
      ['Taxi #viaje-madrid', 4],
    ],
  )
})

const incomeContext = {
  ...context,
  kind: 'income',
  categories: ['Nómina', 'Propinas', 'Ventas', 'Reembolsos y devoluciones'],
}

test('en ingresos se eligen categorías de ingreso', () => {
  const [nomina] = parseQuickEntries('1.200 € nómina en BBVA', incomeContext)
  assert.equal(nomina.monto, 1200)
  assert.equal(nomina.categoria, 'Nómina')
  assert.equal(nomina.cuentaId, 'bbva')

  const [propina] = parseQuickEntries('ayer 50 de propina', incomeContext)
  assert.equal(propina.monto, 50)
  assert.equal(propina.fecha, '2026-12-08')
  assert.equal(propina.categoria, 'Propinas')

  const [venta] = parseQuickEntries('35 € venta en Wallapop', incomeContext)
  assert.equal(venta.categoria, 'Ventas')
})

test('un ingreso no toma categorías de gasto por el comercio', () => {
  const [entry] = parseQuickEntries('20 € devolución Mercadona', incomeContext)
  assert.equal(entry.categoria, 'Reembolsos y devoluciones')
})
