import { forwardManagementWrite } from '../server/edge-management-write.js'
import { handleCors } from '../server/cors.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'
import { createAuthenticatedClient, findOrCreateCategory, sendApiError } from '../server/supabase.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'
import { validateMoney, validateText } from '../server/validation.js'

function monthStart(value) {
  const match = /^\d{4}-(0[1-9]|1[0-2])$/.exec(String(value || '').trim())
  return match ? `${match[0]}-01` : null
}

function mapBudget(row) {
  return {
    id: row.id,
    month: String(row.period_start).slice(0, 7),
    amount: Number(row.planned_amount || 0),
    category: row.categories?.name || 'Otros',
    notes: row.notes || '',
  }
}

export default async function handler(req, res) {
  if (handleCors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store')
  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    if (await forwardManagementWrite(req, res, '/api/presupuestos')) return
    if (req.method !== 'GET') await enforceUserRateLimit(supabase)

    if (req.method === 'GET') {
      const data = await fetchAllSupabaseRows(() => supabase
        .from('budgets')
        .select('id, period_start, planned_amount, notes, categories(name)')
        .eq('user_id', user.id)
        .order('period_start', { ascending: false })
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }))
      return res.status(200).json(data.map(mapBudget))
    }

    if (req.method === 'POST' || req.method === 'PATCH') {
      const body = req.body || {}
      const id = req.method === 'PATCH' ? validateText(body.id, { field: 'El identificador del presupuesto', required: true, maxLength: 128 }) : null
      const patch = {}
      if (req.method === 'POST' || body.month !== undefined) {
        const periodStart = monthStart(body.month)
        if (!periodStart) return res.status(400).json({ error: 'Selecciona un mes válido.' })
        patch.period_start = periodStart
      }
      if (req.method === 'POST' || body.amount !== undefined) {
        patch.planned_amount = validateMoney(body.amount, { field: 'El presupuesto', allowZero: true })
      }
      if (req.method === 'POST' || body.category !== undefined) {
        const category = validateText(body.category, { field: 'La categoría del presupuesto', required: true, maxLength: 80 })
        patch.category_id = await findOrCreateCategory(supabase, user.id, category, 'expense')
      }
      if (body.notes !== undefined || req.method === 'POST') patch.notes = validateText(body.notes, { field: 'Las notas', maxLength: 1000 })
      if (req.method === 'POST') {
        const { data, error } = await supabase.from('budgets').insert({ user_id: user.id, ...patch })
          .select('id, period_start, planned_amount, notes, categories(name)').single()
        if (error?.code === '23505') return res.status(409).json({ error: 'Ya existe un presupuesto para esa categoría y ese mes. Edita el existente.' })
        if (error) throw error
        return res.status(201).json(mapBudget(data))
      }
      if (!Object.keys(patch).length) return res.status(400).json({ error: 'No hay cambios para guardar.' })
      const { data, error } = await supabase.from('budgets').update(patch)
        .eq('id', id).eq('user_id', user.id)
        .select('id, period_start, planned_amount, notes, categories(name)').maybeSingle()
      if (error?.code === '23505') return res.status(409).json({ error: 'Ya existe un presupuesto para esa categoría y ese mes.' })
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el presupuesto.' })
      return res.status(200).json(mapBudget(data))
    }

    if (req.method === 'DELETE') {
      const id = validateText(req.body?.id, { field: 'El identificador del presupuesto', required: true, maxLength: 128 })
      const { data, error } = await supabase.from('budgets').delete()
        .eq('id', id).eq('user_id', user.id).select('id').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el presupuesto.' })
      return res.status(200).json({ success: true, id })
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Método no permitido.' })
  } catch (error) {
    return sendApiError(res, error, 'No se pudo completar la operación de presupuestos.')
  }
}
