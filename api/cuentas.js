import { forwardManagementWrite } from '../server/edge-management-write.js'
import { handleCors } from '../server/cors.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'
import { createAuthenticatedClient, sendApiError } from '../server/supabase.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'
import { ApiValidationError, validateDateOnly, validateEnum, validateIdempotencyKey, validateMoney, validateText } from '../server/validation.js'

// Mensajes que las funciones de transferencias de la base de datos escriben para
// el usuario. Solo estos se muestran tal cual; el resto sigue siendo genérico.
const TRANSFER_USER_ERRORS = new Set([
  'Selecciona dos cuentas diferentes.',
  'El importe debe ser mayor que cero y válido.',
  'La fecha de la transferencia no es válida.',
  'No se recibió una clave de operación válida. Vuelve a intentarlo.',
  'La clave de esta transferencia ya se utilizó con otros datos.',
  'La cuenta de origen no existe o no te pertenece.',
  'La cuenta de destino no existe o no te pertenece.',
  'Las dos cuentas deben estar activas.',
  'Por ahora solo se permiten transferencias entre cuentas de la misma moneda.',
  'Saldo disponible insuficiente en la cuenta de origen.',
  'No se encontró la transferencia.',
  'La transferencia no tiene sus dos movimientos contabilizados; no se puede anular automáticamente.',
])
function transferError(error) {
  if (error?.code === 'P0001' && TRANSFER_USER_ERRORS.has(String(error.message || ''))) {
    const userError = new Error(error.message)
    userError.statusCode = 400
    return userError
  }
  return error
}

const ACCOUNT_TYPES = new Set([
  'bank',
  'cash',
  'debit_card',
  'credit_card',
  'digital_wallet',
  'savings',
  'other',
])

function localTodayKey() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function money(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100
}

function accountBalance(account, transactions, today) {
  const openingDate = account.opening_balance_date || '0001-01-01'
  const ledger = (transactions || []).filter((transaction) =>
    transaction.account_id === account.id &&
    transaction.occurred_on >= openingDate &&
    transaction.occurred_on <= today
  )

  let balance = Number(account.opening_balance || 0)
  for (const transaction of ledger) {
    const amount = Number(transaction.amount || 0)
    if (transaction.kind === 'income' || transaction.kind === 'transfer_in') balance += amount
    if (transaction.kind === 'expense' || transaction.kind === 'transfer_out') balance -= amount
  }

  return {
    id: account.id,
    name: account.name,
    institution: account.institution || '',
    accountType: account.account_type || 'bank',
    currencyCode: String(account.currency_code || 'EUR').trim(),
    balance: money(balance),
    openingBalance: money(account.opening_balance),
    openingBalanceDate: account.opening_balance_date || null,
    lastMovementOn: ledger.reduce((latest, item) =>
      !latest || item.occurred_on > latest ? item.occurred_on : latest, null
    ),
    isActive: account.is_active !== false,
  }
}

async function getOwnedAccount(supabase, userId, accountId) {
  const { data, error } = await supabase.from('accounts')
    .select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active')
    .eq('user_id', userId)
    .eq('id', accountId)
    .maybeSingle()
  if (error) throw error
  return data
}

async function getAccountLedger(supabase, userId, accountId, openingDate, today) {
  return fetchAllSupabaseRows(() => supabase.from('transactions')
    .select('account_id, occurred_on, kind, amount')
    .eq('user_id', userId)
    .eq('account_id', accountId)
    .eq('status', 'posted')
    .gte('occurred_on', openingDate || '0001-01-01')
    .lte('occurred_on', today)
    .order('occurred_on', { ascending: false })
    .order('id', { ascending: true }))
}

export default async function handler(req, res) {
  if (handleCors(req, res)) return
  const method = req.method
  const isTransfersResource = req.query?.resource === 'transfers'
  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method) && !(isTransfersResource && ['GET', 'POST', 'DELETE'].includes(req.method))) {
    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Método no permitido. Las cuentas se desactivan para conservar su historial.' })
  }

  res.setHeader('Cache-Control', 'no-store')
  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    if (await forwardManagementWrite(req, res, '/api/cuentas')) return
    if (req.method !== 'GET') await enforceUserRateLimit(supabase)
    const today = localTodayKey()

    if (isTransfersResource) {
      if (req.method === 'GET') {
        const [rows, accounts, entries] = await Promise.all([
          fetchAllSupabaseRows(() => supabase.from('transfers').select('id, from_account_id, to_account_id, amount, occurred_on, description, created_at')
            .eq('user_id', user.id).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: true })),
          fetchAllSupabaseRows(() => supabase.from('accounts').select('id, name, currency_code')
            .eq('user_id', user.id).order('id', { ascending: true })),
          fetchAllSupabaseRows(() => supabase.from('transactions').select('transfer_id, status')
            .eq('user_id', user.id).not('transfer_id', 'is', null).order('id', { ascending: true })),
        ])
        const accountMap = new Map((accounts || []).map((account) => [account.id, account]))
        const statusMap = new Map()
        for (const entry of entries) {
          const list = statusMap.get(entry.transfer_id) || []
          list.push(entry.status)
          statusMap.set(entry.transfer_id, list)
        }
        return res.status(200).json(rows.map((row) => ({
          id: row.id, fromAccountId: row.from_account_id, toAccountId: row.to_account_id,
          fromAccount: accountMap.get(row.from_account_id)?.name || 'Cuenta no disponible',
          toAccount: accountMap.get(row.to_account_id)?.name || 'Cuenta no disponible',
          currencyCode: String(accountMap.get(row.from_account_id)?.currency_code || 'EUR').trim(),
          amount: Number(row.amount), date: row.occurred_on, description: row.description || '',
          status: (statusMap.get(row.id) || []).length === 2 && (statusMap.get(row.id) || []).every((value) => value === 'void') ? 'cancelled' : 'posted',
        })))
      }
      if (req.method === 'POST') {
        const body = req.body || {}
        const fromAccountId = validateText(body.fromAccountId, { field: 'La cuenta de origen', required: true, maxLength: 128 })
        const toAccountId = validateText(body.toAccountId, { field: 'La cuenta de destino', required: true, maxLength: 128 })
        if (fromAccountId === toAccountId) throw new ApiValidationError('Selecciona dos cuentas distintas.')
        const amount = validateMoney(body.amount, { field: 'El importe de la transferencia' })
        const date = validateDateOnly(body.date, { field: 'La fecha de la transferencia' })
        if (date > today) throw new ApiValidationError('La fecha de la transferencia no puede estar en el futuro.')
        const description = validateText(body.description, { field: 'La descripción', maxLength: 180 })
        const idempotencyKey = validateIdempotencyKey(body.idempotencyKey, { required: true })
        const { data, error } = await supabase.rpc('create_account_transfer', {
          p_from_account_id: fromAccountId, p_to_account_id: toAccountId,
          p_amount: amount, p_occurred_on: date,
          p_description: description,
          p_idempotency_key: idempotencyKey,
        })
        if (error) throw transferError(error)
        return res.status(201).json(data)
      }
      if (method === 'DELETE') {
        const id = validateText(req.body?.id, { field: 'El identificador de la transferencia', required: true, maxLength: 128 })
        const { data, error } = await supabase.rpc('cancel_account_transfer', { p_transfer_id: id })
        if (error) throw transferError(error)
        return res.status(200).json({ success: true, transfer: data })
      }
    }

    if (req.method === 'GET') {
      const [accounts, transactions] = await Promise.all([
        fetchAllSupabaseRows(() => supabase.from('accounts')
          .select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active')
          .eq('user_id', user.id)
          .order('name', { ascending: true })
          .order('id', { ascending: true })),
        fetchAllSupabaseRows(() => supabase.from('transactions')
          .select('account_id, occurred_on, kind, amount')
          .eq('user_id', user.id)
          .eq('status', 'posted')
          .lte('occurred_on', today)
          .order('occurred_on', { ascending: false })
          .order('id', { ascending: true })),
      ])
      return res.status(200).json(accounts.map((account) => accountBalance(account, transactions, today)))
    }

    if (req.method === 'POST') {
      const body = req.body || {}
      const name = validateText(body.name, { field: 'El nombre de la cuenta', required: true, maxLength: 120 })
      const institution = validateText(body.institution, { field: 'La entidad bancaria', maxLength: 120 })
      const accountType = validateEnum(body.accountType || 'bank', [...ACCOUNT_TYPES], { field: 'El tipo de cuenta' })
      const currencyCode = validateText(String(body.currencyCode || 'EUR').trim().toUpperCase(), { field: 'La moneda', required: true, maxLength: 3 })
      if (!/^[A-Z]{3}$/.test(currencyCode)) throw new ApiValidationError('La moneda debe ser un código de tres letras, por ejemplo EUR.')
      const openingBalance = validateMoney(body.openingBalance ?? 0, { field: 'El saldo inicial', allowZero: true, allowNegative: true })
      const openingBalanceDate = validateDateOnly(String(body.openingBalanceDate || today), { field: 'La fecha del saldo inicial' })

      const { data, error } = await supabase.from('accounts').insert({
        user_id: user.id,
        name,
        institution,
        account_type: accountType,
        currency_code: currencyCode,
        opening_balance: money(openingBalance),
        opening_balance_date: openingBalanceDate,
        is_active: true,
      }).select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active').single()

      if (error?.code === '23505') return res.status(409).json({ error: 'Ya tienes una cuenta con ese nombre. Usa otro nombre para distinguirla.' })
      if (error) throw error
      return res.status(201).json(accountBalance(data, [], today))
    }

    const body = req.body || {}
    const accountId = validateText(body.accountId || body.id, { field: 'El identificador de la cuenta', required: true, maxLength: 128 })

    const account = await getOwnedAccount(supabase, user.id, accountId)
    if (!account) return res.status(404).json({ error: 'No se encontró esa cuenta en tu espacio financiero.' })

    if (req.method === 'DELETE') {
      if (money(account.opening_balance) !== 0) {
        return res.status(409).json({ error: 'No se puede eliminar una cuenta que conserva un saldo inicial distinto de cero. Ajusta primero su saldo a cero o desactívala.' })
      }

      const { data: deleted, error: deleteError } = await supabase.from('accounts')
        .delete()
        .eq('user_id', user.id)
        .eq('id', account.id)
        .select('id')
        .maybeSingle()

      if (deleteError?.code === '23503') {
        return res.status(409).json({
          error: 'No se puede eliminar esta cuenta porque tiene movimientos o registros asociados (transferencias, reservas, pagos, deudas o capturas bancarias). Desactívala para conservar todo su historial.',
        })
      }
      if (deleteError) throw deleteError
      if (!deleted) return res.status(404).json({ error: 'La cuenta ya no existe o no se pudo eliminar.' })
      return res.status(200).json({ success: true, id: deleted.id })
    }


    const patch = {}
    if (body.name !== undefined) {
      patch.name = validateText(body.name, { field: 'El nombre de la cuenta', required: true, maxLength: 120 })
    }
    if (body.institution !== undefined) patch.institution = validateText(body.institution, { field: 'La entidad bancaria', maxLength: 120 })
    if (body.accountType !== undefined) {
      patch.account_type = validateEnum(body.accountType, [...ACCOUNT_TYPES], { field: 'El tipo de cuenta' })
    }
    if (body.currencyCode !== undefined) {
      const currencyCode = validateText(String(body.currencyCode || '').trim().toUpperCase(), { field: 'La moneda', required: true, maxLength: 3 })
      if (!/^[A-Z]{3}$/.test(currencyCode)) throw new ApiValidationError('La moneda debe ser un código de tres letras, por ejemplo EUR.')
      if (currencyCode !== String(account.currency_code || 'EUR').trim().toUpperCase()) {
        const { count, error: movementCountError } = await supabase.from('transactions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('account_id', account.id)
        if (movementCountError) throw movementCountError
        if ((count || 0) > 0) {
          return res.status(409).json({ error: 'No puedes cambiar la moneda de una cuenta con movimientos. Crea otra cuenta con la moneda correcta y conserva esta como histórica.' })
        }
        patch.currency_code = currencyCode
      }
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') throw new ApiValidationError('El estado activo debe ser verdadero o falso.')
      patch.is_active = body.isActive
    }

    let ledger = []
    if (body.balance !== undefined) {
      const targetBalance = validateMoney(body.balance, { field: 'El saldo de la cuenta', allowZero: true, allowNegative: true })

      ledger = await getAccountLedger(supabase, user.id, account.id, account.opening_balance_date, today)
      const ledgerNet = ledger.reduce((total, transaction) => {
        const amount = Number(transaction.amount || 0)
        if (transaction.kind === 'income' || transaction.kind === 'transfer_in') return total + amount
        if (transaction.kind === 'expense' || transaction.kind === 'transfer_out') return total - amount
        return total
      }, 0)
      patch.opening_balance = money(targetBalance - ledgerNet)
    }

    if (!Object.keys(patch).length) return res.status(400).json({ error: 'No se han indicado cambios para guardar.' })
    patch.updated_at = new Date().toISOString()

    const { data, error } = await supabase.from('accounts')
      .update(patch)
      .eq('user_id', user.id)
      .eq('id', account.id)
      .select('id, name, institution, account_type, currency_code, opening_balance, opening_balance_date, is_active')
      .single()

    if (error?.code === '23505') return res.status(409).json({ error: 'Ya existe una cuenta con ese nombre.' })
    if (error) throw error

    if (!ledger.length) ledger = await getAccountLedger(supabase, user.id, account.id, data.opening_balance_date, today)
    return res.status(200).json(accountBalance(data, ledger, today))
  } catch (error) {
    return sendApiError(res, error, 'No se pudieron cargar o guardar las cuentas.')
  }
}
