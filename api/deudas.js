import { forwardManagementWrite } from '../server/edge-management-write.js'
import { handleCors } from '../server/cors.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'
import { createAuthenticatedClient, findOrCreateCategory, sendApiError } from '../server/supabase.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'
import { ApiValidationError, validateDateOnly, validateEnum, validateIdempotencyKey, validateMoney, validateText } from '../server/validation.js'

function debtForUi(row) {
  return {
    id: row.id,
    direction: row.direction,
    personName: row.person_name,
    description: row.description || '',
    originalAmount: Number(row.original_amount || 0),
    outstandingAmount: Number(row.outstanding_amount || 0),
    dueOn: row.due_on || null,
    status: row.status,
    accountId: row.account_id || null,
  }
}

export default async function handler(req, res) {
  if (handleCors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store')
  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    if (await forwardManagementWrite(req, res, '/api/deudas')) return
    if (req.method !== 'GET') await enforceUserRateLimit(supabase)

    if (req.method === 'GET') {
      const data = await fetchAllSupabaseRows(() => supabase.from('debts')
        .select('id, direction, person_name, description, original_amount, outstanding_amount, due_on, status, account_id')
        .eq('user_id', user.id).order('created_at', { ascending: false }).order('id', { ascending: true }))
      return res.status(200).json(data.map(debtForUi))
    }

    if (req.method === 'POST' && req.body?.action === 'settle') {
      const body = req.body
      const id = validateText(body.id, { field: 'La deuda', required: true, maxLength: 128 })
      const accountId = validateText(body.accountId, { field: 'La cuenta', required: true, maxLength: 128 })
      const idempotencyKey = validateIdempotencyKey(body.idempotencyKey, { required: true })
      const amount = validateMoney(body.amount, { field: 'El importe' })
      const occurredOn = validateDateOnly(body.occurredOn, { field: 'La fecha del movimiento' })
      const { data: currentDebt, error: readError } = await supabase.from('debts')
        .select('id, direction').eq('id', id).eq('user_id', user.id).maybeSingle()
      if (readError) throw readError
      if (!currentDebt) return res.status(404).json({ error: 'No se encontró la deuda seleccionada.' })
      const transactionKind = currentDebt.direction === 'receivable' ? 'income' : 'expense'
      const categoryName = currentDebt.direction === 'receivable' ? 'Cobros de préstamos' : 'Pago de deudas'
      const categoryId = await findOrCreateCategory(supabase, user.id, categoryName, transactionKind)
      const { data: settlement, error: settlementError } = await supabase.rpc('register_debt_settlement', {
        p_debt_id: id,
        p_account_id: accountId,
        p_amount: amount,
        p_occurred_on: occurredOn,
        p_idempotency_key: idempotencyKey,
        p_category_id: categoryId,
      })
      if (settlementError) throw settlementError
      const { data: updatedDebt, error: updateError } = await supabase.from('debts')
        .select('id, direction, person_name, description, original_amount, outstanding_amount, due_on, status, account_id')
        .eq('id', id).eq('user_id', user.id).single()
      if (updateError) throw updateError
      return res.status(200).json({
        success: true,
        debt: debtForUi(updatedDebt),
        transactionId: settlement?.transactionId || null,
        alreadyRecorded: Boolean(settlement?.alreadyRecorded),
      })
    }

    if (req.method === 'POST' && ['receivable', 'payable'].includes(req.body?.direction)) {
      const body = req.body
      const direction = validateEnum(body.direction, ['receivable', 'payable'], { field: 'El tipo de deuda' })
      const isReceivable = direction === 'receivable'
      const accountId = validateText(body.accountId, { field: 'La cuenta', required: true, maxLength: 128 })
      const idempotencyKey = validateIdempotencyKey(body.idempotencyKey, { required: true })
      const amount = validateMoney(body.amount ?? body.originalAmount, { field: 'El importe original' })
      const outstanding = validateMoney(body.outstandingAmount ?? amount, { field: 'El importe pendiente', allowZero: true })
      if (outstanding > amount) throw new ApiValidationError('El importe pendiente no puede superar el importe original.')
      const occurredOn = validateDateOnly(body.occurredOn, { field: 'La fecha del préstamo' })
      const dueOn = validateDateOnly(body.dueOn, { field: 'La fecha de vencimiento', required: false })
      const personName = validateText(body.personName, { field: 'La persona', required: true, maxLength: 120 })
      const description = validateText(body.description, { field: 'La descripción', maxLength: 500 })
      const categoryName = isReceivable ? 'Préstamos concedidos' : 'Préstamos recibidos'
      const categoryKind = isReceivable ? 'expense' : 'income'
      const categoryId = await findOrCreateCategory(supabase, user.id, categoryName, categoryKind)
      const { data: created, error: createError } = await supabase.rpc('register_debt_creation', {
        p_direction: direction,
        p_person_name: personName,
        p_description: description,
        p_original_amount: amount,
        p_outstanding_amount: outstanding,
        p_due_on: dueOn,
        p_account_id: accountId,
        p_occurred_on: occurredOn,
        p_idempotency_key: idempotencyKey,
        p_category_id: categoryId,
      })
      if (createError) throw createError
      const { data: debt, error: readError } = await supabase.from('debts')
        .select('id, direction, person_name, description, original_amount, outstanding_amount, due_on, status, account_id')
        .eq('id', created.debtId).eq('user_id', user.id).single()
      if (readError) throw readError
      return res.status(201).json({ ...debtForUi(debt), alreadyRecorded: Boolean(created.alreadyRecorded), transactionId: created.transactionId || null })
    }

    if (req.method === 'POST' || req.method === 'PATCH') {
      const body = req.body || {}
      const id = req.method === 'PATCH'
        ? validateText(body.id, { field: 'El identificador de la deuda', required: true, maxLength: 128 })
        : null

      let current = null
      if (req.method === 'PATCH') {
        const { data, error } = await supabase.from('debts')
          .select('id, original_amount, outstanding_amount, direction, status')
          .eq('id', id).eq('user_id', user.id).maybeSingle()
        if (error) throw error
        if (!data) return res.status(404).json({ error: 'No se encontró la deuda.' })
        current = data
      }

      const patch = {}
      if (req.method === 'POST' || body.personName !== undefined) {
        patch.person_name = validateText(body.personName, { field: 'La persona', required: true, maxLength: 120 })
      }
      if (req.method === 'POST' || body.direction !== undefined) {
        patch.direction = validateEnum(body.direction, ['receivable', 'payable'], { field: 'El tipo de deuda' })
      }
      if (body.description !== undefined || req.method === 'POST') patch.description = validateText(body.description, { field: 'La descripción', maxLength: 500 })
      if (body.dueOn !== undefined) patch.due_on = validateDateOnly(body.dueOn, { field: 'La fecha de vencimiento', required: false })

      if (req.method === 'POST' || body.amount !== undefined || body.originalAmount !== undefined) {
        patch.original_amount = validateMoney(body.amount ?? body.originalAmount, { field: 'El importe original' })
      }
      if (body.outstandingAmount !== undefined) {
        patch.outstanding_amount = validateMoney(body.outstandingAmount, { field: 'El saldo pendiente', allowZero: true })
      } else if (req.method === 'POST') {
        patch.outstanding_amount = patch.original_amount
      }

      const resultingOriginal = patch.original_amount ?? Number(current?.original_amount || 0)
      const resultingOutstanding = patch.outstanding_amount ?? Number(current?.outstanding_amount || 0)
      if (resultingOutstanding > resultingOriginal) {
        return res.status(400).json({ error: 'El importe pendiente no puede superar el importe original.' })
      }

      if (body.status !== undefined) {
        patch.status = validateEnum(body.status, ['open', 'partially_settled', 'settled', 'written_off'], { field: 'El estado de la deuda' })
      } else if (patch.outstanding_amount !== undefined || req.method === 'POST') {
        patch.status = resultingOutstanding === 0
          ? 'settled'
          : resultingOutstanding < resultingOriginal
            ? 'partially_settled'
            : 'open'
      }

      const query = req.method === 'POST'
        ? supabase.from('debts').insert({ user_id: user.id, ...patch })
        : supabase.from('debts').update(patch).eq('id', id).eq('user_id', user.id)
      const { data, error } = await query
        .select('id, direction, person_name, description, original_amount, outstanding_amount, due_on, status, account_id')
        .single()
      if (error) throw error
      return res.status(req.method === 'POST' ? 201 : 200).json(debtForUi(data))
    }

    if (req.method === 'DELETE') {
      const id = validateText(req.body?.id, { field: 'El identificador de la deuda', required: true, maxLength: 128 })
      const { data, error } = await supabase.from('debts').delete()
        .eq('id', id).eq('user_id', user.id).select('id').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró la deuda.' })
      return res.status(200).json({ success: true, id })
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Método no permitido.' })
  } catch (error) {
    return sendApiError(res, error, 'No se pudo completar la operación de deudas.')
  }
}
