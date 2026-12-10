import { handleCors } from '../server/cors.js'
import { createAuthenticatedClient, sendApiError } from '../server/supabase.js'
import { fromCents, toCents } from '../src/lib/finance-core.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'

export default async function handler(req, res) {
  if (handleCors(req, res)) return;
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Método no permitido.' })
  }

  res.setHeader('Cache-Control', 'no-store')
  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    await enforceUserRateLimit(supabase)
    const year = Number(req.body?.year)
    const month = Number(req.body?.month)
    if (!Number.isInteger(year) || year < 1900 || year > 2200 || !Number.isInteger(month) || month < 0 || month > 11) {
      return res.status(400).json({ error: 'El periodo solicitado no es válido.' })
    }

    const start = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)
    const end = new Date(Date.UTC(year, month + 1, 1)).toISOString().slice(0, 10)

    const movements = await fetchAllSupabaseRows(() => supabase
      .from('transactions')
      .select('kind, amount')
      .eq('user_id', user.id)
      .eq('status', 'posted')
      .gte('occurred_on', start)
      .lt('occurred_on', end)
      .order('occurred_on', { ascending: true })
      .order('id', { ascending: true }))

    // All arithmetic in integer cents (AGENTS.md): no decimal sums with number.
    const sumCents = (rows) => rows.reduce((sum, row) => sum + toCents(row.amount || 0), 0)
    const incomeCents = sumCents(movements.filter((x) => x.kind === 'income'))
    const expenseCents = sumCents(movements.filter((x) => x.kind === 'expense'))

    const balances = await fetchAllSupabaseRows(() => supabase
      .from('account_balances').select('user_id, account_id, current_balance')
      .eq('user_id', user.id)
      .order('account_id', { ascending: true }))
    const currentCents = balances.reduce((sum, item) => sum + toCents(item.current_balance || 0), 0)

    // The closing balance is the balance at the end of the requested month, not today's:
    // undo every movement dated after the month and the opening amount of accounts that
    // did not exist yet.
    const accounts = await fetchAllSupabaseRows(() => supabase
      .from('accounts').select('id, opening_balance, opening_balance_date')
      .eq('user_id', user.id)
      .order('id', { ascending: true }))
    const openingDateByAccount = new Map(accounts.map((row) => [row.id, String(row.opening_balance_date || '')]))
    const laterMovements = await fetchAllSupabaseRows(() => supabase
      .from('transactions')
      .select('account_id, kind, amount, occurred_on')
      .eq('user_id', user.id)
      .eq('status', 'posted')
      .gte('occurred_on', end)
      .order('occurred_on', { ascending: true })
      .order('id', { ascending: true }))
    const laterDeltaCents = laterMovements.reduce((sum, row) => {
      const openedOn = openingDateByAccount.get(row.account_id)
      if (openedOn && String(row.occurred_on) < openedOn) return sum
      const amount = toCents(row.amount || 0)
      if (row.kind === 'income' || row.kind === 'transfer_in') return sum + amount
      if (row.kind === 'expense' || row.kind === 'transfer_out') return sum - amount
      return sum
    }, 0)
    const notYetOpenedCents = accounts
      .filter((row) => String(row.opening_balance_date || '') >= end)
      .reduce((sum, row) => sum + toCents(row.opening_balance || 0), 0)

    const closingCents = currentCents - laterDeltaCents - notYetOpenedCents
    const openingCents = closingCents - incomeCents + expenseCents
    const income = fromCents(incomeCents)
    const expenses = fromCents(expenseCents)
    const closing = fromCents(closingCents)
    const opening = fromCents(openingCents)

    const { data: saved, error: saveError } = await supabase.from('monthly_closings').upsert({
      user_id: user.id,
      period_start: start,
      opening_balance: opening,
      income_total: income,
      expense_total: expenses,
      closing_balance: closing,
    }, { onConflict: 'user_id,period_start' })
      .select('period_start, opening_balance, income_total, expense_total, closing_balance')
      .single()
    if (saveError) throw saveError

    return res.status(200).json({ ok: true, closing: saved })
  } catch (error) {
    return sendApiError(res, error, 'No se pudo cerrar el mes.')
  }
}
