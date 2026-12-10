import test from 'node:test'
import assert from 'node:assert/strict'
import {
  budgetsAtRisk,
  buildNotificationItems,
  duePayments,
  notificationBadgeCount,
} from '../src/lib/notification-center.js'

const today = '2026-12-10'
const event = (id, date, status = 'planned', type = 'fixed') => ({
  id,
  date,
  status,
  type,
  title: 'Pago ' + id,
  amount: 15,
})

test('solo avisa de pagos sin pagar vencidos o de los próximos 3 días', () => {
  const result = duePayments(
    [
      event('vencido', '2026-12-05'),
      event('hoy', '2026-12-10'),
      event('pronto', '2026-12-13'),
      event('lejos', '2026-12-14'),
      event('pagado', '2026-12-09', 'paid'),
      event('gasto', '2026-12-09', 'planned', 'expense'),
    ],
    today,
  )
  assert.deepEqual(
    result.map((item) => item.id),
    ['vencido', 'hoy', 'pronto'],
  )
  assert.equal(result[0].overdue, true)
  assert.equal(result[1].dueToday, true)
})

test('presupuestos al 80 % o más, sumados en céntimos y sin acentos', () => {
  const risky = budgetsAtRisk(
    [
      { month: '2026-12', category: 'Alimentación', amount: 100 },
      { month: '2026-12', category: 'Ocio', amount: 50 },
      { month: '2026-11', category: 'Ocio', amount: 1 },
    ],
    [
      { fecha: '2026-12-02', categoria: 'Alimentacion', monto: 50.1 },
      { fecha: '2026-12-03', categoria: 'Alimentación', monto: 29.9 },
      { fecha: '2026-12-04', categoria: 'Ocio', monto: 10 },
      { fecha: '2026-11-30', categoria: 'Alimentación', monto: 500 },
    ],
    '2026-12',
  )
  assert.equal(risky.length, 1)
  assert.equal(risky[0].category, 'Alimentación')
  assert.equal(risky[0].spentCents, 8000)
  assert.equal(risky[0].percent, 80)
})

test('ordena de lo más urgente a lo menos y cuenta el globo', () => {
  const items = buildNotificationItems({
    today,
    pendingCount: 2,
    paymentEvents: [
      event('pronto', '2026-12-12'),
      event('vencido', '2026-12-01'),
    ],
    budgets: [
      { month: '2026-12', category: 'Ocio', amount: 10 },
      { month: '2026-12', category: 'Ropa', amount: 100 },
    ],
    expenses: [
      { fecha: '2026-12-02', categoria: 'Ocio', monto: 12 },
      { fecha: '2026-12-02', categoria: 'Ropa', monto: 90 },
    ],
    anomalies: [{ id: 'a1', type: 'duplicate', concepto: 'Bar', monto: 3 }],
  })
  assert.deepEqual(
    items.map((item) => item.id),
    [
      'pending',
      'vencido',
      'budget-ocio',
      'pronto',
      'budget-ropa',
      'anomaly-a1',
    ],
  )
  assert.equal(items[2].tone, 'danger')
  assert.equal(notificationBadgeCount(items), 7)
})

test('sin nada pendiente no hay avisos', () => {
  const items = buildNotificationItems({ today })
  assert.deepEqual(items, [])
  assert.equal(notificationBadgeCount(items), 0)
})

test('un aviso de presupuesto descartado se oculta solo en su nivel y su mes', () => {
  const budgets = [{ month: '2026-12', category: 'JEREMI', amount: 100 }]
  const over = [{ fecha: '2026-12-05', categoria: 'JEREMI', monto: 111.7 }]
  const near = [{ fecha: '2026-12-05', categoria: 'JEREMI', monto: 85 }]
  const base = { today: '2026-12-10', budgets }

  const visible = buildNotificationItems({ ...base, expenses: over })
  const item = visible.find((entry) => entry.kind === 'budget')
  assert.equal(item.dismissKey, 'presupuesto:2026-12:jeremi:superado')

  const hidden = buildNotificationItems({
    ...base,
    expenses: over,
    dismissedBudgets: [item.dismissKey],
  })
  assert.equal(hidden.filter((entry) => entry.kind === 'budget').length, 0)
  assert.equal(notificationBadgeCount(hidden), 0)

  // Descartar el aviso del 80 % no oculta el de presupuesto superado.
  const nearKey = buildNotificationItems({ ...base, expenses: near }).find(
    (entry) => entry.kind === 'budget',
  ).dismissKey
  const stillOver = buildNotificationItems({
    ...base,
    expenses: over,
    dismissedBudgets: [nearKey],
  })
  assert.equal(stillOver.filter((entry) => entry.kind === 'budget').length, 1)
})
