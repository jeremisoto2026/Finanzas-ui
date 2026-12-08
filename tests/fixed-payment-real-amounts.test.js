import test from 'node:test'
import assert from 'node:assert/strict'
import {
  describeAmountDifference,
  formatAmountInput,
  parsePaidAmount,
  summarizeFixedPaymentHistory,
} from '../src/lib/fixed-payment-amounts.js'
import {
  findFixedPaymentReconciliation,
  normalizeMerchantName,
  reconciliationToleranceCents,
} from '../src/lib/fixed-payment-reconciliation.js'

// Datos inventados: un envío mensual previsto en 300 €.
const envio = {
  id: 'envio-1',
  name: 'Envío familia',
  amount: 300,
  amount_mode: 'fixed',
  merchant_patterns: [],
  next_due_on: '2026-12-05',
  status: 'active',
  account_id: 'cuenta-a',
  category_id: 'familia',
  fixed_payment_records: [],
}

test('lee el importe pagado con coma o punto y lo prepara para la casilla', () => {
  assert.equal(parsePaidAmount('298,31'), 298.31)
  assert.equal(parsePaidAmount(' 298.31 '), 298.31)
  assert.equal(parsePaidAmount('0'), null)
  assert.equal(parsePaidAmount('12,345'), null)
  assert.equal(parsePaidAmount('abc'), null)
  assert.equal(formatAmountInput(300), '300,00')
  assert.equal(formatAmountInput(298.3), '298,30')
  assert.equal(formatAmountInput(0), '')
  assert.equal(formatAmountInput(null), '')
})

test('explica la diferencia entre lo pagado y lo previsto en céntimos exactos', () => {
  const less = describeAmountDifference(298.31, 300)
  assert.equal(less.tone, 'less')
  assert.equal(less.differenceCents, -169)
  assert.match(less.text, /^1,69\s€ menos de lo previsto$/)

  const more = describeAmountDifference(0.3, 0.1)
  assert.equal(more.tone, 'more')
  assert.equal(more.differenceCents, 20)
  assert.match(more.text, /más de lo previsto/)

  assert.equal(describeAmountDifference(300, 300).text, 'Igual que lo previsto')
  assert.equal(describeAmountDifference(null, 300), null)
})

test('resume el historial con lo previsto de cada periodo y usa el actual en los antiguos', () => {
  const summary = summarizeFixedPaymentHistory(
    [
      {
        id: 'a',
        periodo: '2026-10-05',
        fechaPago: '2026-10-05',
        monto: 300,
        montoPrevisto: null,
        cuenta: 'A',
      },
      {
        id: 'c',
        periodo: '2026-12-05',
        fechaPago: '2026-12-04',
        monto: 298.31,
        montoPrevisto: 300,
        cuenta: 'A',
      },
      {
        id: 'b',
        periodo: '2026-11-05',
        fechaPago: '2026-11-06',
        monto: 301.5,
        montoPrevisto: 300,
        cuenta: 'B',
      },
    ],
    300,
  )
  assert.deepEqual(
    summary.rows.map((row) => row.id),
    ['c', 'b', 'a'],
  )
  assert.equal(summary.rows[0].difference.tone, 'less')
  assert.equal(summary.rows[2].plannedEstimated, true)
  assert.equal(summary.count, 3)
  assert.equal(summary.totalPaid, 899.81)
  assert.equal(summary.totalPlanned, 900)
  assert.equal(summary.averagePaid, 299.94)
  assert.equal(summary.totalDifference.differenceCents, -19)
  assert.deepEqual(summarizeFixedPaymentHistory(null, 300).rows, [])
  assert.equal(summarizeFixedPaymentHistory([], 300).totalDifference, null)
})

test('normaliza el comercio igual que la base de datos', () => {
  assert.equal(normalizeMerchantName('  Envío   FAMILIA  '), 'envío familia')
  assert.equal(normalizeMerchantName(''), null)
  assert.equal(normalizeMerchantName('x'.repeat(100)).length, 80)
})

test('la tolerancia depende de cómo se vincula el pago', () => {
  assert.equal(reconciliationToleranceCents(30000, 'strict', false), 600)
  assert.equal(reconciliationToleranceCents(1000, 'strict', false), 50)
  assert.equal(reconciliationToleranceCents(30000, 'strict', true), 7500)
  assert.equal(reconciliationToleranceCents(30000, 'learned', false), 7500)
  assert.equal(reconciliationToleranceCents(1000, 'learned', false), 500)
  assert.equal(reconciliationToleranceCents(30000, 'manual', false), 15000)
})

test('298,31 € se vincula solo con el pago previsto de 300 €', () => {
  const result = findFixedPaymentReconciliation(
    {
      amount: 298.31,
      occurredOn: '2026-12-05',
      accountId: 'cuenta-a',
      merchant: 'Remesa',
    },
    [envio],
  )
  assert.equal(result.automaticMatch?.paymentId, 'envio-1')
  assert.equal(result.automaticMatch?.matchMode, 'strict')
  assert.equal(result.automaticMatch?.exactAmount, false)
})

test('un comercio ya aprendido se reconoce solo aunque el importe cambie bastante', () => {
  const learned = { ...envio, merchant_patterns: ['remesas rápidas'] }
  const unknown = findFixedPaymentReconciliation(
    {
      amount: 270,
      occurredOn: '2026-12-05',
      accountId: 'cuenta-a',
      merchant: 'Remesas Rápidas',
    },
    [envio],
  )
  assert.equal(unknown.automaticMatch, null)

  const result = findFixedPaymentReconciliation(
    {
      amount: 270,
      occurredOn: '2026-12-05',
      accountId: 'cuenta-a',
      merchant: 'Remesas  Rápidas',
    },
    [learned],
  )
  assert.equal(result.automaticMatch?.paymentId, 'envio-1')
  assert.equal(result.automaticMatch?.matchMode, 'learned')
  assert.equal(result.automaticMatch?.merchantMatches, true)
})

test('un pago de importe variable acepta hasta un 25 % de diferencia', () => {
  const variable = {
    ...envio,
    amount_mode: 'variable',
    amount: 60,
    category_id: 'luz',
  }
  const result = findFixedPaymentReconciliation(
    { amount: 71.4, occurredOn: '2026-12-05', accountId: 'cuenta-a' },
    [variable],
  )
  assert.equal(result.automaticMatch?.paymentId, 'envio-1')
  assert.equal(
    findFixedPaymentReconciliation(
      { amount: 71.4, occurredOn: '2026-12-05', accountId: 'cuenta-a' },
      [{ ...variable, montoVariable: false, amount_mode: 'fixed' }],
    ).automaticMatch,
    null,
  )
})

test('si el importe es muy distinto solo sugiere el pago cuando la categoría coincide', () => {
  const sameCategory = findFixedPaymentReconciliation(
    {
      amount: 250,
      occurredOn: '2026-12-05',
      accountId: 'cuenta-a',
      categoryId: 'familia',
    },
    [envio],
  )
  assert.equal(sameCategory.automaticMatch, null)
  assert.equal(sameCategory.suggestions[0]?.paymentId, 'envio-1')
  assert.equal(sameCategory.suggestions[0]?.matchMode, 'manual')

  const otherCategory = findFixedPaymentReconciliation(
    {
      amount: 250,
      occurredOn: '2026-12-05',
      accountId: 'cuenta-a',
      categoryId: 'ocio',
    },
    [envio],
  )
  assert.deepEqual(otherCategory.suggestions, [])

  const mentioned = findFixedPaymentReconciliation(
    {
      amount: 250,
      occurredOn: '2026-12-05',
      accountId: 'cuenta-a',
      description: 'Transferencia envío familia diciembre',
    },
    [envio],
  )
  assert.equal(mentioned.suggestions[0]?.nameMentioned, true)
})
