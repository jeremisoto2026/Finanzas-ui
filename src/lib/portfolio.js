import { fromCents, sumMoney, toCents } from './finance-core.js'
import { fetchAllSupabaseRows } from './supabase-pagination.js'

// Inversiones y compraventa («Mi patrimonio»). Lo usan la ruta /api/patrimonio de
// Vercel y la app Android, que lee directamente de Supabase con la sesión del
// usuario: las dos devuelven exactamente la misma forma.

export const INVESTMENT_KINDS = [
  { value: 'fund', label: 'Fondo' },
  { value: 'etf', label: 'ETF' },
  { value: 'stock', label: 'Acciones' },
  { value: 'crypto', label: 'Cripto' },
  { value: 'deposit', label: 'Depósito' },
  { value: 'pension', label: 'Plan de pensiones' },
  { value: 'other', label: 'Otra' },
]

export function investmentKindLabel(kind) {
  return INVESTMENT_KINDS.find((item) => item.value === kind)?.label || 'Otra'
}

export function investmentForUi(row, movements = []) {
  const own = movements
    .filter((movement) => movement.investment_id === row.id)
    .map((movement) => ({
      id: movement.id,
      kind: movement.kind,
      amount: Number(movement.amount || 0),
      occurredOn: movement.occurred_on,
      accountId: movement.account_id || null,
    }))
    .sort((a, b) => String(b.occurredOn).localeCompare(String(a.occurredOn)))
  const contributedCents = toCents(
    sumMoney(
      own.filter((item) => item.kind === 'contribution'),
      (item) => item.amount,
    ),
  )
  const withdrawnCents = toCents(
    sumMoney(
      own.filter((item) => item.kind === 'withdrawal'),
      (item) => item.amount,
    ),
  )
  const investedCents = contributedCents - withdrawnCents
  const valueCents = toCents(row.current_value || 0)
  const gainCents = valueCents - investedCents
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    currentValue: fromCents(valueCents),
    valueUpdatedOn: row.value_updated_on || null,
    notes: row.notes || '',
    status: row.status,
    contributed: fromCents(contributedCents),
    withdrawn: fromCents(withdrawnCents),
    invested: fromCents(investedCents),
    gain: fromCents(gainCents),
    // Rentabilidad sobre lo que sigue metido; sin dinero metido no hay porcentaje.
    gainPercent:
      investedCents > 0
        ? Math.round((gainCents / investedCents) * 1000) / 10
        : null,
    movements: own,
  }
}

export function resaleItemForUi(row) {
  const purchaseCents = toCents(row.purchase_price || 0)
  const saleCents = row.sale_price == null ? null : toCents(row.sale_price)
  return {
    id: row.id,
    name: row.name,
    purchasePrice: fromCents(purchaseCents),
    purchasedOn: row.purchased_on,
    purchaseAccountId: row.purchase_account_id || null,
    expectedPrice:
      row.expected_price == null ? null : Number(row.expected_price),
    salePrice: saleCents == null ? null : fromCents(saleCents),
    soldOn: row.sold_on || null,
    saleAccountId: row.sale_account_id || null,
    status: row.status,
    notes: row.notes || '',
    profit: saleCents == null ? null : fromCents(saleCents - purchaseCents),
  }
}

// Resumen para la cabecera: el valor de las inversiones activas, lo que hay
// metido en cosas sin vender (a precio de compra) y lo ganado vendiendo.
export function summarizePortfolio(
  { investments = [], resaleItems = [] },
  month,
) {
  const active = investments.filter((item) => item.status !== 'closed')
  const inStock = resaleItems.filter((item) => item.status === 'in_stock')
  const sold = resaleItems.filter((item) => item.status === 'sold')
  const soldThisMonth = month
    ? sold.filter((item) => String(item.soldOn || '').startsWith(month))
    : sold
  return {
    investmentsValue: sumMoney(active, (item) => item.currentValue),
    investmentsGain: sumMoney(active, (item) => item.gain),
    investmentsInvested: sumMoney(active, (item) => item.invested),
    stockValue: sumMoney(inStock, (item) => item.purchasePrice),
    stockCount: inStock.length,
    soldCount: sold.length,
    resaleProfit: sumMoney(sold, (item) => item.profit || 0),
    resaleProfitThisMonth: sumMoney(soldThisMonth, (item) => item.profit || 0),
  }
}

export function netWorth(accountsTotal, summary) {
  return fromCents(
    toCents(accountsTotal || 0) +
      toCents(summary.investmentsValue || 0) +
      toCents(summary.stockValue || 0),
  )
}

export async function loadPortfolio(client, userId) {
  const [investments, movements, resaleItems] = await Promise.all([
    fetchAllSupabaseRows(() =>
      client
        .from('investments')
        .select(
          'id, name, kind, current_value, value_updated_on, notes, status, created_at',
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
    ),
    fetchAllSupabaseRows(() =>
      client
        .from('investment_movements')
        .select('id, investment_id, kind, amount, occurred_on, account_id')
        .eq('user_id', userId)
        .order('occurred_on', { ascending: false })
        .order('id', { ascending: true }),
    ),
    fetchAllSupabaseRows(() =>
      client
        .from('resale_items')
        .select(
          'id, name, purchase_price, purchased_on, purchase_account_id, expected_price, sale_price, sold_on, sale_account_id, status, notes, created_at',
        )
        .eq('user_id', userId)
        .order('purchased_on', { ascending: false })
        .order('id', { ascending: true }),
    ),
  ])
  return {
    investments: investments.map((row) => investmentForUi(row, movements)),
    resaleItems: resaleItems.map(resaleItemForUi),
  }
}
