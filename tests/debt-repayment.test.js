import test from 'node:test'
import assert from 'node:assert/strict'
import {
  findRepaymentDebt,
  remainingAfter,
  repaymentProblem,
} from '../src/lib/debt-repayment.js'

const debts = [
  {
    id: 'd1',
    direction: 'receivable',
    personName: 'Ana López',
    outstandingAmount: 50,
    status: 'open',
  },
  {
    id: 'd2',
    direction: 'receivable',
    personName: 'José',
    outstandingAmount: 20,
    status: 'partially_settled',
  },
  {
    id: 'd3',
    direction: 'payable',
    personName: 'Marta',
    outstandingAmount: 30,
    status: 'open',
  },
  {
    id: 'd4',
    direction: 'receivable',
    personName: 'Luis',
    outstandingAmount: 0,
    status: 'settled',
  },
]

test('reconoce a quien te debe dinero por su nombre, con o sin tildes', () => {
  assert.equal(findRepaymentDebt('Ana me devolvió la cena', debts)?.id, 'd1')
  assert.equal(findRepaymentDebt('Bizum de ana lopez', debts)?.id, 'd1')
  assert.equal(findRepaymentDebt('jose me pagó', debts)?.id, 'd2')
})

test('no propone deudas que tú debes, saldadas o dudosas', () => {
  assert.equal(findRepaymentDebt('Marta', debts), null)
  assert.equal(findRepaymentDebt('Luis', debts), null)
  assert.equal(findRepaymentDebt('Nómina de noviembre', debts), null)
  const twoAnas = [
    ...debts,
    {
      id: 'd5',
      direction: 'receivable',
      personName: 'Ana Ruiz',
      outstandingAmount: 10,
      status: 'open',
    },
  ]
  assert.equal(findRepaymentDebt('Ana me devolvió', twoAnas), null)
  assert.equal(findRepaymentDebt('Ana Ruiz me devolvió', twoAnas)?.id, 'd5')
})

test('comprueba el importe en céntimos', () => {
  assert.equal(repaymentProblem(20, debts[0]), '')
  assert.equal(repaymentProblem(50.01, debts[0]), 'exceeds')
  assert.equal(remainingAfter(0.1 + 0.2, { outstandingAmount: 0.3 }), 0)
  assert.equal(remainingAfter(20, debts[0]), 30)
})
