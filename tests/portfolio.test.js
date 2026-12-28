import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createSourceReader } from './helpers/source-text.js'
import {
  investmentForUi,
  netWorth,
  resaleItemForUi,
  summarizePortfolio,
} from '../src/lib/portfolio.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = createSourceReader(root)

test('una inversión calcula lo metido, la ganancia y el porcentaje en céntimos', () => {
  const investment = investmentForUi(
    {
      id: 'i1',
      name: 'Fondo',
      kind: 'fund',
      current_value: '1100.10',
      status: 'active',
    },
    [
      {
        id: 'm1',
        investment_id: 'i1',
        kind: 'contribution',
        amount: '0.1',
        occurred_on: '2026-01-01',
      },
      {
        id: 'm2',
        investment_id: 'i1',
        kind: 'contribution',
        amount: '999.9',
        occurred_on: '2026-02-01',
      },
      {
        id: 'm3',
        investment_id: 'i1',
        kind: 'withdrawal',
        amount: '0.2',
        occurred_on: '2026-03-01',
      },
      {
        id: 'x',
        investment_id: 'otra',
        kind: 'contribution',
        amount: '50',
        occurred_on: '2026-03-01',
      },
    ],
  )
  assert.equal(investment.contributed, 1000)
  assert.equal(investment.invested, 999.8)
  assert.equal(investment.gain, 100.3)
  assert.equal(investment.gainPercent, 10)
  assert.equal(investment.movements.length, 3)
  assert.equal(investment.movements[0].id, 'm3')
})

test('sin dinero metido no se inventa un porcentaje', () => {
  const investment = investmentForUi(
    {
      id: 'i1',
      name: 'Regalo',
      kind: 'other',
      current_value: '30',
      status: 'active',
    },
    [],
  )
  assert.equal(investment.gain, 30)
  assert.equal(investment.gainPercent, null)
})

test('la compraventa suma lo ganado, lo de este mes y lo que queda sin vender', () => {
  const items = [
    {
      id: 'a',
      name: 'Consola',
      purchase_price: '180',
      purchased_on: '2026-12-01',
      sale_price: '260',
      sold_on: '2026-12-05',
      status: 'sold',
    },
    {
      id: 'b',
      name: 'Bici',
      purchase_price: '100',
      purchased_on: '2026-10-01',
      sale_price: '90',
      sold_on: '2026-11-02',
      status: 'sold',
    },
    {
      id: 'c',
      name: 'Móvil',
      purchase_price: '150.55',
      purchased_on: '2026-12-10',
      status: 'in_stock',
    },
  ].map(resaleItemForUi)
  assert.equal(items[1].profit, -10)
  const summary = summarizePortfolio(
    {
      investments: [
        { status: 'active', currentValue: 200, gain: 5, invested: 195 },
        { status: 'closed', currentValue: 999, gain: 1, invested: 1 },
      ],
      resaleItems: items,
    },
    '2026-12',
  )
  assert.equal(summary.resaleProfit, 70)
  assert.equal(summary.resaleProfitThisMonth, 80)
  assert.equal(summary.stockValue, 150.55)
  assert.equal(summary.stockCount, 1)
  assert.equal(summary.investmentsValue, 200)
  assert.equal(netWorth(1000.1, summary), 1350.65)
})

test('el patrimonio se guarda por la Edge Function y se lee igual en web y Android', () => {
  const edge = read('supabase/functions/finance-management-write/index.ts')
  assert.match(
    edge,
    /"\/api\/cuentas", "\/api\/patrimonio"\]\.includes\(path\)/,
  )
  assert.match(edge, /await portfolio\(db, userId, method, body\)/)
  assert.match(edge, /db\.rpc\("register_investment_movement"/)
  assert.match(edge, /throw portfolioError\(error\)/)

  const api = read('api/patrimonio.js')
  assert.match(api, /forwardManagementWrite\(req, res, '\/api\/patrimonio'\)/)
  assert.match(api, /loadPortfolio\(supabase, user\.id\)/)

  const android = read('src/lib/supabase.js')
  assert.match(android, /'\/api\/deudas', '\/api\/patrimonio'\]\)/)
  assert.match(android, /return handleAndroidPortfolio\(\)/)

  assert.match(
    read('src/components/layout/Layout.jsx'),
    /'Mi patrimonio'\) return <Patrimonio \/>/,
  )
})

test('las tablas de patrimonio tienen RLS y sus movimientos se anulan al borrar', () => {
  const sql = read(
    'supabase/migrations/20261228120000_investments_and_resale.sql',
  )
  for (const table of ['investments', 'investment_movements', 'resale_items']) {
    assert.match(
      sql,
      new RegExp(`alter table public\\.${table} enable row level security`),
    )
  }
  assert.match(sql, /\(select auth\.uid\(\)\) = user_id/)
  assert.doesNotMatch(sql, /security definer/)
  assert.match(sql, /after delete on public\.investment_movements/)
  assert.match(sql, /after delete on public\.resale_items/)
})
