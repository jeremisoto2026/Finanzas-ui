import { handleCors } from '../server/cors.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'
import { createAuthenticatedClient, findOrCreateCategory, findOwnedAccountId, sendApiError } from '../server/supabase.js'
import { transactionForUi } from '../server/finance.js'
import { uniqueCategoryNames } from '../src/lib/category-utils.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'
import { forwardManagementWrite } from '../server/edge-management-write.js'
import { validateDateOnly, validateIdempotencyKey, validateMoney, validateText } from '../server/validation.js'

export default async function handler(req, res) {
  if (handleCors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store')

  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    if (await forwardManagementWrite(req, res, '/api/ingresos')) return
    if (req.method !== 'GET') await enforceUserRateLimit(supabase)

    if (req.method === 'GET' && req.query?.resource === 'categories') {
      const { data, error } = await supabase
        .from('categories')
        .select('name')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .in('direction', ['income', 'both'])
        .order('name', { ascending: true })
      if (error) throw error
      return res.status(200).json(uniqueCategoryNames((data || []).map((row) => row.name)))
    }

    if (req.method === 'GET') {
      const data = await fetchAllSupabaseRows(() => supabase
        .from('transactions')
        .select('id, account_id, amount, occurred_on, description, payment_method, categories(name), accounts(name)')
        .eq('user_id', user.id)
        .eq('kind', 'income')
        .eq('status', 'posted')
        .order('occurred_on', { ascending: false })
        .order('id', { ascending: true }))
      return res.status(200).json(data.map(transactionForUi))
    }

    if (req.method === 'POST') {
      const body = req.body || {}
      const description = validateText(body.concepto, { field: 'El concepto', required: true, maxLength: 180 })
      const amount = validateMoney(body.monto, { field: 'El importe' })
      const occurredOn = validateDateOnly(body.fecha, { field: 'La fecha' })
      const paymentMethod = validateText(body.metodo, { field: 'El método de pago', maxLength: 80 })
      const idempotencyKey = validateIdempotencyKey(body.idempotencyKey)
      const categoryName = validateText(body.categoria, { field: 'La categoría', maxLength: 80 }) || 'Otros ingresos'

      const categoryId = await findOrCreateCategory(supabase, user.id, categoryName, 'income')
      const accountId = await findOwnedAccountId(supabase, user.id, validateText(body.cuentaId, { field: 'La cuenta', required: true, maxLength: 128 }))
      const { data, error } = await supabase.from('transactions').insert({
        user_id: user.id,
        account_id: accountId,
        category_id: categoryId,
        kind: 'income',
        status: 'posted',
        amount,
        occurred_on: occurredOn,
        description,
        payment_method: paymentMethod,
        idempotency_key: idempotencyKey,
      }).select('id, account_id, amount, occurred_on, description, payment_method, categories(name), accounts(name)').single()
      if (error) throw error
      return res.status(201).json(transactionForUi(data))
    }

    if (req.method === 'PATCH') {
      const body = req.body || {}
      const id = validateText(body.id, { field: 'El identificador del ingreso', required: true, maxLength: 128 })
      const patch = {}
      if (body.concepto !== undefined) patch.description = validateText(body.concepto, { field: 'El concepto', required: true, maxLength: 180 })
      if (body.monto !== undefined) patch.amount = validateMoney(body.monto, { field: 'El importe' })
      if (body.fecha !== undefined) patch.occurred_on = validateDateOnly(body.fecha, { field: 'La fecha' })
      if (body.categoria !== undefined) {
        const categoryName = validateText(body.categoria, { field: 'La categoría', required: true, maxLength: 80 })
        patch.category_id = await findOrCreateCategory(supabase, user.id, categoryName, 'income')
      }
      if (body.cuentaId !== undefined) patch.account_id = await findOwnedAccountId(supabase, user.id, validateText(body.cuentaId, { field: 'La cuenta', required: true, maxLength: 128 }))
      if (body.metodo !== undefined) patch.payment_method = validateText(body.metodo, { field: 'El método de pago', maxLength: 80 })
      if (!Object.keys(patch).length) return res.status(400).json({ error: 'No hay cambios para guardar.' })
      const { data, error } = await supabase.from('transactions').update(patch)
        .eq('id', id).eq('user_id', user.id).eq('kind', 'income').eq('status', 'posted')
        .select('id, account_id, amount, occurred_on, description, payment_method, categories(name), accounts(name)').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el ingreso.' })
      return res.status(200).json(transactionForUi(data))
    }

    if (req.method === 'DELETE') {
      const id = validateText(req.body?.id ?? req.query?.id, { field: 'El identificador del ingreso', required: true, maxLength: 128 })
      const { data, error } = await supabase.from('transactions')
        .update({ status: 'void' }).eq('id', id).eq('user_id', user.id).eq('kind', 'income').eq('status', 'posted')
        .select('id').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el ingreso.' })
      return res.status(200).json({ success: true, id })
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Método no permitido.' })
  } catch (error) {
    return sendApiError(res, error, 'No se pudieron cargar o guardar los ingresos.')
  }
}
