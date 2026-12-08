import { forwardManagementWrite } from '../server/edge-management-write.js'
import { handleCors } from '../server/cors.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'
import { createAuthenticatedClient, findOrCreateCategory, findOrCreateAccount, sendApiError } from '../server/supabase.js'
import { fixedPaymentForUi } from '../server/finance.js'
import { validateDateOnly, validateFrequency, validateMoney, validateText } from '../server/validation.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'

const allowedFrequencies = new Set(['weekly', 'biweekly', 'monthly', 'quarterly', 'yearly', 'custom'])

function validateFixedPayment(body, partial = false) {
  const patch = {}
  if (!partial || body.nombre !== undefined) {
    patch.name = validateText(body.nombre, { field: 'El nombre del pago fijo', required: true, maxLength: 120 })
  }
  if (!partial || body.monto !== undefined) {
    patch.amount = validateMoney(body.monto, { field: 'El importe del pago fijo' })
  }
  if (!partial || body.frecuencia !== undefined) {
    patch.frequency = validateFrequency(body.frecuencia, { field: 'La frecuencia del pago', allowed: [...allowedFrequencies] })
  }
  if (body.fechaInicio !== undefined) {
    patch.next_due_on = validateDateOnly(body.fechaInicio, { field: 'La fecha del próximo pago', required: false })
  }
  if (body.metodo !== undefined) patch.payment_method = validateText(body.metodo, { field: 'El método de pago', maxLength: 80 })
  if (body.notificacion !== undefined) {
    if (typeof body.notificacion !== 'boolean') throw new Error('La configuración de notificación debe ser verdadera o falsa.')
    patch.notification_enabled = body.notificacion
  }
  if (body.notas !== undefined) patch.notes = validateText(body.notas, { field: 'Las notas', maxLength: 1000 })
  return patch
}

export default async function handler(req, res) {
  if (handleCors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store')
  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    if (await forwardManagementWrite(req, res, '/api/pagos-fijos')) return
    if (req.method !== 'GET') await enforceUserRateLimit(supabase)

    if (req.method === 'GET') {
      const data = await fetchAllSupabaseRows(() => supabase
        .from('fixed_payments')
        .select('id, name, amount, amount_mode, merchant_patterns, payment_method, frequency, next_due_on, status, notification_enabled, notes, categories(name), accounts(name), fixed_payment_records(id, period_key, due_on, paid_on, amount, planned_amount, transaction_id, accounts(name))')
        .eq('user_id', user.id)
        .neq('status', 'cancelled')
        .order('next_due_on', { ascending: true })
        .order('id', { ascending: true }))
      return res.status(200).json(data.map((row) => {
        const mapped = fixedPaymentForUi(row)
        const history = (row.fixed_payment_records || []).map((record) => ({
          id: record.id, periodo: record.period_key, vencimiento: record.due_on,
          fechaPago: record.paid_on, monto: Number(record.amount || 0),
          montoPrevisto: record.planned_amount === null || record.planned_amount === undefined ? null : Number(record.planned_amount),
          transactionId: record.transaction_id, cuenta: record.accounts?.name || '',
        })).sort((a, b) => String(b.fechaPago).localeCompare(String(a.fechaPago)))
        const todayMadrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
        return { ...mapped, historialPagos: history,
          pagadoPeriodo: history.some((record) => record.periodo === mapped.fechaInicio),
          periodoBloqueado: history.length > 0 && Boolean(mapped.fechaInicio) && mapped.fechaInicio > todayMadrid }
      }))
    }

    if (req.method === 'POST') {
      const body = req.body || {}
      if (body.action === 'mark_paid') {
        const id = validateText(body.id, { field: 'El pago fijo', required: true, maxLength: 128 })
        const accountId = validateText(body.accountId, { field: 'La cuenta', required: true, maxLength: 128 })
        const paidOn = validateDateOnly(body.paidOn, { field: 'La fecha real del pago' })
        const periodKey = validateDateOnly(body.periodKey, { field: 'El periodo del pago' })
        const { data, error } = await supabase.rpc('register_fixed_payment', {
          p_fixed_payment_id: id, p_account_id: accountId,
          p_paid_on: paidOn, p_period_key: periodKey,
        })
        if (error) throw error
        return res.status(200).json({ success: true, ...data })
      }
      let patch
      try { patch = validateFixedPayment(body) } catch (error) {
        return res.status(400).json({ error: error.message })
      }
      if (body.categoria) patch.category_id = await findOrCreateCategory(supabase, user.id, validateText(body.categoria, { field: 'La categoría', required: true, maxLength: 80 }), 'expense')
      if (body.cuenta) patch.account_id = await findOrCreateAccount(supabase, user.id, validateText(body.cuenta, { field: 'La cuenta', required: true, maxLength: 120 }))
      const { data, error } = await supabase.from('fixed_payments').insert({
        user_id: user.id,
        ...patch,
        status: 'active',
      }).select('id, name, amount, payment_method, frequency, next_due_on, status, notification_enabled, notes, categories(name), accounts(name)').single()
      if (error) throw error
      return res.status(201).json(fixedPaymentForUi(data))
    }

    if (req.method === 'PATCH') {
      const body = req.body || {}
      const id = validateText(body.id, { field: 'El identificador del pago fijo', required: true, maxLength: 128 })
      const patch = {}
      if (body.activo !== undefined) {
        if (typeof body.activo !== 'boolean') return res.status(400).json({ error: 'El estado activo no es válido.' })
        patch.status = body.activo ? 'active' : 'paused'
      }
      try { Object.assign(patch, validateFixedPayment(body, true)) } catch (error) {
        return res.status(400).json({ error: error.message })
      }
      if (body.categoria !== undefined) patch.category_id = await findOrCreateCategory(supabase, user.id, validateText(body.categoria, { field: 'La categoría', required: true, maxLength: 80 }), 'expense')
      if (body.cuenta !== undefined) patch.account_id = body.cuenta ? await findOrCreateAccount(supabase, user.id, validateText(body.cuenta, { field: 'La cuenta', required: true, maxLength: 120 })) : null
      if (!Object.keys(patch).length) return res.status(400).json({ error: 'No hay cambios para guardar.' })
      const { data, error } = await supabase.from('fixed_payments')
        .update(patch).eq('id', id).eq('user_id', user.id)
        .select('id, name, amount, payment_method, frequency, next_due_on, status, notification_enabled, notes, categories(name), accounts(name)')
        .maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el pago fijo.' })
      return res.status(200).json(fixedPaymentForUi(data))
    }

    if (req.method === 'DELETE') {
      const id = validateText(req.body?.id, { field: 'El identificador del pago', required: true, maxLength: 128 })
      const { data, error } = await supabase.from('fixed_payments')
        .update({ status: 'cancelled' }).eq('id', id).eq('user_id', user.id)
        .select('id').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el pago fijo.' })
      return res.status(200).json({ success: true, id })
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Método no permitido.' })
  } catch (error) {
    return sendApiError(res, error, 'No se pudo completar la operación de pagos fijos.')
  }
}
