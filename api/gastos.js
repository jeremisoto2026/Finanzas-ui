import { handleCors } from '../server/cors.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'
import { createAuthenticatedClient, findOrCreateCategory, findOwnedAccountId, sendApiError } from '../server/supabase.js'
import { transactionForUi } from '../server/finance.js'
import { handleMerchantResource } from '../server/merchant-capture.js'
import { uniqueCategoryNames } from '../src/lib/category-utils.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'
import { forwardManagementWrite } from '../server/edge-management-write.js'
import { validateDateOnly, validateIdempotencyKey, validateMoney, validateTags, validateText } from '../server/validation.js'

async function isInstallmentLinked(supabase, userId, transactionId) {
  const { data, error } = await supabase.from('installments')
    .select('id')
    .eq('user_id', userId)
    .eq('transaction_id', transactionId)
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export default async function handler(req, res) {
  if (handleCors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store')

  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    // Merchant rules and captured notices are writes like any other: same quota.
    // Merchant lookups have their own allowance, charged only when they reach OpenStreetMap.
    const resource = String(req.query?.resource || '')
    if (req.method !== 'GET' && (resource === 'merchant-rules' || resource === 'notification-captures'))
      await enforceUserRateLimit(supabase)
    if (await handleMerchantResource(req, res, supabase, user)) return
    if (await forwardManagementWrite(req, res, '/api/gastos')) return
    if (req.method !== 'GET') await enforceUserRateLimit(supabase)

    if (req.method === 'GET') {
      if (req.query?.resource === 'categories') {
        const { data, error } = await supabase
          .from('categories')
          .select('name')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .in('direction', ['expense', 'both'])
          .order('name', { ascending: true })

        if (error) throw error

        return res.status(200).json(uniqueCategoryNames((data || []).map((row) => row.name)))
      }

      const data = await fetchAllSupabaseRows(() => supabase
        .from('transactions')
        .select('id, account_id, amount, occurred_on, description, payment_method, tags, categories(name), accounts(name)')
        .eq('user_id', user.id)
        .eq('kind', 'expense')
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
      const categoryName = validateText(body.categoria, { field: 'La categoría', maxLength: 80 }) || 'Otros gastos'

      const categoryId = await findOrCreateCategory(supabase, user.id, categoryName, 'expense')
      const accountId = await findOwnedAccountId(supabase, user.id, validateText(body.cuentaId, { field: 'La cuenta', required: true, maxLength: 128 }))
      const { data, error } = await supabase.from('transactions').insert({
        user_id: user.id,
        account_id: accountId,
        category_id: categoryId,
        kind: 'expense',
        status: 'posted',
        amount,
        occurred_on: occurredOn,
        description,
        payment_method: paymentMethod,
        tags: validateTags(body.etiquetas),
        idempotency_key: idempotencyKey,
      }).select('id, account_id, amount, occurred_on, description, payment_method, tags, categories(name), accounts(name)').single()

      if (error) throw error
      return res.status(201).json(transactionForUi(data))
    }

    if (req.method === 'PATCH') {
      const body = req.body || {}
      const id = validateText(body.id, { field: 'El identificador del gasto', required: true, maxLength: 128 })
      if (await isInstallmentLinked(supabase, user.id, body.id)) {
        return res.status(409).json({ error: 'Este gasto está vinculado a una cuota. Para mantener el saldo y el calendario sincronizados, edítalo desde Gestión financiera.' })
      }

      const patch = {}
      if (body.concepto !== undefined) patch.description = validateText(body.concepto, { field: 'El concepto', required: true, maxLength: 180 })
      if (body.monto !== undefined) patch.amount = validateMoney(body.monto, { field: 'El importe' })
      if (body.fecha !== undefined) patch.occurred_on = validateDateOnly(body.fecha, { field: 'La fecha' })
      if (body.categoria !== undefined) {
        const categoryName = validateText(body.categoria, { field: 'La categoría', required: true, maxLength: 80 })
        patch.category_id = await findOrCreateCategory(supabase, user.id, categoryName, 'expense')
      }
      if (body.cuentaId !== undefined) patch.account_id = await findOwnedAccountId(supabase, user.id, validateText(body.cuentaId, { field: 'La cuenta', required: true, maxLength: 128 }))
      if (body.metodo !== undefined) patch.payment_method = validateText(body.metodo, { field: 'El método de pago', maxLength: 80 })
      if (body.etiquetas !== undefined) patch.tags = validateTags(body.etiquetas)
      if (!Object.keys(patch).length) return res.status(400).json({ error: 'No hay cambios para guardar.' })

      const { data, error } = await supabase.from('transactions').update(patch)
        .eq('id', id).eq('user_id', user.id).eq('kind', 'expense').eq('status', 'posted')
        .select('id, account_id, amount, occurred_on, description, payment_method, tags, categories(name), accounts(name)').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el gasto.' })
      return res.status(200).json(transactionForUi(data))
    }

    if (req.method === 'DELETE') {
      const id = validateText(req.body?.id ?? req.query?.id, { field: 'El identificador del gasto', required: true, maxLength: 128 })
      if (await isInstallmentLinked(supabase, user.id, id)) {
        return res.status(409).json({ error: 'Este gasto está vinculado a una cuota. Anula o corrige el pago desde Gestión financiera para no dejar una cuota pagada sin su movimiento.' })
      }
      const { data, error } = await supabase.from('transactions')
        .update({ status: 'void' })
        .eq('id', id).eq('user_id', user.id).eq('kind', 'expense').eq('status', 'posted')
        .select('id').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el gasto.' })
      return res.status(200).json({ success: true, id })
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Método no permitido.' })
  } catch (error) {
    return sendApiError(res, error, 'No se pudieron cargar o guardar los gastos.')
  }
}
