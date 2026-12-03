import test from 'node:test'
import assert from 'node:assert/strict'
import cases from './fixtures/notifications/bank-notification-evaluation.json' with { type: 'json' }
import { parsePaymentNotification } from '../src/lib/notification-parser.js'
import {
  classifyExplicitBankNotificationDirection,
  classifyIncomeNotice,
  classifyExpenseMerchant,
  extractBankAmount,
} from '../supabase/functions/notification-capture-sync/finance-intelligence.js'

const categories = [
  'Alimentación',
  'Salud e higiene',
  'Nómina',
  'Devolución de préstamo',
  'Devoluciones',
  'Ingresos financieros',
  'Prestaciones',
  'Otros ingresos',
].map((name) => ({ id: name, name }))

function runCase(item) {
  const parsed = parsePaymentNotification({
    sourceApp: item.sourceApp,
    title: item.title,
    text: item.text,
    occurredAt: '2026-12-03T12:00:00.000Z',
  }, categories.map((item) => item.name))
  const income = classifyIncomeNotice(item.text, categories)
  const explicit = classifyExplicitBankNotificationDirection(item.text)
  const direction = explicit || (income.category ? 'income' : null) || (parsed.isPayment ? 'expense' : null)
  const genericAmount = extractBankAmount(item.text)
  const amountCents = parsed.isPayment
    ? Math.round(Number(parsed.amount) * 100)
    : (direction === 'income' || direction === 'expense' ? genericAmount?.amountCents ?? null : null)
  const currency = parsed.isPayment
    ? parsed.currencyCode || 'EUR'
    : (direction === 'income' || direction === 'expense' ? genericAmount?.currencyCode ?? null : null)
  const merchant = parsed.isPayment ? parsed.merchant : null
  const expense = merchant ? classifyExpenseMerchant(merchant, categories) : null
  const category = income.categoryName || expense?.category?.name || null
  return {
    direction: direction || 'unknown',
    amountCents,
    currency,
    merchant,
    category,
    ignore: direction === null,
  }
}

test('the synthetic bank corpus contains at least 60 independent cases', () => {
  assert.ok(cases.length >= 60)
  assert.equal(new Set(cases.map((item) => item.id)).size, cases.length)
  assert.ok(cases.some((item) => item.requestedCurrency === 'USD'))
  assert.ok(cases.some((item) => item.requestedCurrency === 'GBP'))
  assert.ok(cases.some((item) => /tu otra cuenta/i.test(item.text)))
})

test('JS deterministic classifiers meet direction, amount, category and ignore targets', () => {
  const metrics = {
    direction: { correct: 0, total: 0 },
    amount: { correct: 0, total: 0 },
    currency: { correct: 0, total: 0 },
    merchant: { correct: 0, total: 0 },
    category: { correct: 0, total: 0 },
    ignore: { correct: 0, total: 0 },
  }
  const failures = []
  for (const item of cases) {
    const actual = runCase(item)
    const expected = item.expected
    const fields = ['direction', 'ignore', 'amountCents', 'currency', 'merchant', 'category']
    for (const field of fields) {
      const expectedValue = expected[field]
      if (expectedValue === undefined) continue
      const metric = field === 'amountCents' ? 'amount' : field
      metrics[metric].total += 1
      if (actual[field] === expectedValue) metrics[metric].correct += 1
      else failures.push({ id: item.id, field, expected: expectedValue, actual: actual[field] })
    }
  }
  const rates = Object.fromEntries(Object.entries(metrics).map(([key, value]) => [
    key,
    { ...value, accuracy: value.total ? Number((value.correct / value.total).toFixed(4)) : null },
  ]))
  console.log('Evaluación determinista JS:', JSON.stringify(rates, null, 2))
  assert.deepEqual(failures, [], JSON.stringify({ rates, failures }, null, 2))
  assert.ok(rates.direction.accuracy >= 0.9)
  assert.ok(rates.amount.accuracy >= 0.9)
  assert.ok(rates.category.accuracy >= 0.9)
  assert.ok(rates.ignore.accuracy >= 0.95)
})
