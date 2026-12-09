import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeDebtsForMonth } from '../src/lib/dashboard-debts.js'

const debts = [
  {
    id: 'a',
    direction: 'payable',
    outstandingAmount: 100.1,
    dueOn: '2026-12-20',
    status: 'open',
  },
  {
    id: 'b',
    direction: 'payable',
    outstandingAmount: 50.2,
    dueOn: '2026-11-10',
    status: 'partially_settled',
  },
  {
    id: 'c',
    direction: 'payable',
    outstandingAmount: 999,
    dueOn: null,
    status: 'open',
  },
  {
    id: 'd',
    direction: 'payable',
    outstandingAmount: 80,
    dueOn: '2027-01-05',
    status: 'open',
  },
  {
    id: 'e',
    direction: 'payable',
    outstandingAmount: 70,
    dueOn: '2026-12-02',
    status: 'settled',
  },
  {
    id: 'f',
    direction: 'receivable',
    outstandingAmount: 30,
    dueOn: '2026-12-15',
    status: 'open',
  },
  {
    id: 'g',
    direction: 'receivable',
    outstandingAmount: 0,
    dueOn: '2026-12-15',
    status: 'open',
  },
]

test('suma en céntimos las deudas del mes actual e incluye las vencidas pendientes', () => {
  const summary = summarizeDebtsForMonth(debts, '2026-12', '2026-12-06')
  assert.equal(summary.payableDue, 150.3)
  assert.equal(summary.payableCount, 2)
  assert.equal(summary.receivableDue, 30)
  assert.equal(summary.receivableCount, 1)
  assert.equal(summary.overdueCount, 1)
})

test('en un mes futuro solo cuenta lo que vence en ese mes', () => {
  const summary = summarizeDebtsForMonth(debts, '2027-01', '2026-12-06')
  assert.equal(summary.payableDue, 80)
  assert.equal(summary.receivableDue, 0)
})

test('ignora deudas sin fecha, saldadas o sin importe pendiente', () => {
  const summary = summarizeDebtsForMonth(debts, '2026-10', '2026-12-06')
  assert.equal(summary.payableDue, 0)
  assert.equal(summary.payableCount, 0)
})

test('las deudas sin fecha se separan y no cuentan en el mes', () => {
  const summary = summarizeDebtsForMonth(
    [
      ...debts,
      {
        id: 'h',
        direction: 'receivable',
        outstandingAmount: 80.05,
        dueOn: '',
        status: 'open',
      },
      {
        id: 'i',
        direction: 'payable',
        outstandingAmount: 1,
        dueOn: null,
        status: 'settled',
      },
    ],
    '2026-12',
    '2026-12-06',
  )
  assert.equal(summary.undatedPayable, 999)
  assert.equal(summary.undatedPayableCount, 1)
  assert.equal(summary.undatedReceivable, 80.05)
  assert.equal(summary.undatedReceivableCount, 1)
  assert.equal(summary.payableDue, 150.3)
})
