import { forwardManagementWrite } from '../server/edge-management-write.js'
import { handleCors } from '../server/cors.js'
import { enforceUserRateLimit } from '../server/rate-limit.js'
import { createAuthenticatedClient, findOrCreateCategory, sendApiError } from '../server/supabase.js'
import { installmentPlanForUi } from '../server/finance.js'
import { toCents } from '../src/lib/finance-core.js'
import { fetchAllSupabaseRows } from '../server/supabase-pagination.js'
import { ApiValidationError, validateDateOnly, validateEnum, validateFrequency, validateMoney, validateText } from '../server/validation.js'

function validDateOnly(value) {
  const date = String(value || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}

function normalizeInstallment(item, userId, planId, fallbackNumber) {
  const installmentNumber = Number(item.numero ?? item.installment_number ?? fallbackNumber)
  const amount = validateMoney(item.monto ?? item.amount, { field: 'El importe de la cuota' })
  const dueOn = validateDateOnly(String(item.fecha ?? item.due_on ?? ''), { field: 'La fecha de la cuota' })
  if (!Number.isInteger(installmentNumber) || installmentNumber < 1 || installmentNumber > 1200) {
    throw new ApiValidationError('El número de cuota no es válido.')
  }
  if (item.pagada !== undefined && typeof item.pagada !== 'boolean') throw new ApiValidationError('El estado de pago de la cuota no es válido.')
  if (item.status !== undefined) validateEnum(item.status, ['paid', 'pending'], { field: 'El estado de la cuota' })
  const paid = item.pagada !== undefined ? item.pagada : item.status === 'paid'
  const paidOn = paid ? validateDateOnly(String(item.fechaPago ?? item.paid_on ?? ''), { field: 'La fecha real de pago' }) : null
  return {
    user_id: userId,
    plan_id: planId,
    installment_number: installmentNumber,
    amount,
    due_on: dueOn,
    paid_on: paidOn,
    status: paid ? 'paid' : 'scheduled',
    due_date_precision: item.fechaPrecision || 'day',
    notes: validateText(item.notas, { field: 'Las notas de la cuota', maxLength: 1000 }),
  }
}

async function readPlans(supabase, userId) {
  const plans = await fetchAllSupabaseRows(() => supabase
    .from('installment_plans')
    .select('id, name, total_amount, installments_total, start_on, frequency, status, payment_method, notes, start_date_precision, cash_price, categories(name)')
    .eq('user_id', userId)
    .neq('status', 'cancelled')
    .order('start_on', { ascending: true })
    .order('id', { ascending: true }))

  if (!plans.length) return []
  const items = await fetchAllSupabaseRows(() => supabase
    .from('installments')
    .select('id, user_id, plan_id, installment_number, amount, due_on, paid_on, status, transaction_id, notes, due_date_precision')
    .eq('user_id', userId)
    .order('installment_number', { ascending: true })
    .order('id', { ascending: true }))

  const grouped = new Map()
  for (const item of items) {
    if (!grouped.has(item.plan_id)) grouped.set(item.plan_id, [])
    grouped.get(item.plan_id).push(item)
  }
  return plans.map((plan) => installmentPlanForUi(plan, grouped.get(plan.id) || []))
}

export default async function handler(req, res) {
  if (handleCors(req, res)) return;
  res.setHeader('Cache-Control', 'no-store')
  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    if (await forwardManagementWrite(req, res, '/api/compras-cuotas')) return
    if (req.method !== 'GET') await enforceUserRateLimit(supabase)

    if (req.method === 'GET') {
      return res.status(200).json(await readPlans(supabase, user.id))
    }

    if (req.method === 'POST') {
      const body = req.body || {}
      if (body.action === 'pay_installment') {
        const installmentId = validateText(body.installmentId, { field: 'La cuota', required: true, maxLength: 128 })
        const planId = validateText(body.planId, { field: 'El plan de cuotas', required: true, maxLength: 128 })
        const existingTransactionId = body.existingTransactionId
          ? validateText(body.existingTransactionId, { field: 'El movimiento existente', required: true, maxLength: 128 })
          : null
        const accountId = existingTransactionId ? null : validateText(body.accountId, { field: 'La cuenta', required: true, maxLength: 128 })
        const paidOn = existingTransactionId ? null : validateDateOnly(body.paidOn, { field: 'La fecha real del pago' })
        const { data: payment, error: paymentError } = await supabase.rpc('register_installment_payment', {
          p_installment_id: installmentId,
          p_account_id: accountId,
          p_paid_on: paidOn,
          p_existing_transaction_id: existingTransactionId,
        })
        if (paymentError) throw paymentError
        const plans = await readPlans(supabase, user.id)
        const plan = plans.find((item) => item.id === planId)
        if (!plan) return res.status(404).json({ error: 'La compra a cuotas no se encontró después de registrar el movimiento.' })
        return res.status(200).json({
          success: true,
          plan: plan || null,
          transactionId: payment?.transactionId || null,
          alreadyRecorded: Boolean(payment?.alreadyRecorded),
        })
      }
      const name = validateText(body.concepto, { field: 'El concepto de la compra', required: true, maxLength: 180 })
      const totalAmount = validateMoney(body.montoTotal, { field: 'El importe total' })
      const totalInstallments = Number(body.cuotasTotales)
      if (!Number.isInteger(totalInstallments) || totalInstallments < 1 || totalInstallments > 1200) {
        throw new ApiValidationError('El número de cuotas debe estar entre 1 y 1.200.')
      }
      const startOn = validateDateOnly(body.fechaInicio, { field: 'La fecha de inicio' })

      if (!Array.isArray(body.historialCuotas) || body.historialCuotas.length > 1200 ||
          body.historialCuotas.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
        throw new ApiValidationError('El calendario de cuotas no tiene un formato válido.')
      }
      const history = body.historialCuotas
      if (history.length !== totalInstallments) {
        return res.status(400).json({ error: 'El número de cuotas del calendario debe coincidir con el total indicado.' })
      }
      const paidDatesValid = history.every((item) => {
        const paid = Boolean(item.pagada ?? item.status === 'paid')
        if (!paid) return true
        const paidOn = String(item.fechaPago ?? item.paid_on ?? '')
        if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return false
        const parsedPaidOn = new Date(`${paidOn}T00:00:00.000Z`)
        return Number.isFinite(parsedPaidOn.getTime()) && parsedPaidOn.toISOString().slice(0, 10) === paidOn
      })
      if (!paidDatesValid) {
        return res.status(400).json({ error: 'Cada cuota marcada como pagada debe incluir una fecha real de pago.' })
      }
      const normalizedHistory = history.map((item, index) => ({
        number: Number(item.numero ?? item.installment_number ?? index + 1),
        amount: Number(item.monto ?? item.amount),
        dueOn: String(item.fecha ?? item.due_on ?? '').slice(0, 10),
      }))
      const sequenceValid = normalizedHistory.every((item, index) => (
        Number.isInteger(item.number) && item.number === index + 1
        && Number.isFinite(item.amount) && item.amount > 0
        && /^\d{4}-\d{2}-\d{2}$/.test(item.dueOn)
        && Number.isFinite(Date.parse(`${item.dueOn}T00:00:00.000Z`))
        && new Date(`${item.dueOn}T00:00:00.000Z`).toISOString().slice(0, 10) === item.dueOn
      ))
      if (!sequenceValid) {
        return res.status(400).json({ error: 'El calendario contiene cuotas inválidas, fechas incompletas o números repetidos.' })
      }
      const scheduledTotalCents = normalizedHistory.reduce((sum, item) => sum + toCents(item.amount), 0)
      if (scheduledTotalCents !== toCents(totalAmount)) {
        return res.status(400).json({ error: 'La suma de las cuotas no coincide con el importe total de la compra.' })
      }
      const frequency = validateFrequency(body.frecuenciaPago, { field: 'La frecuencia de pago', allowed: ['weekly', 'biweekly', 'monthly', 'quarterly'] })

      // Evita crear dos planes para la misma compra si se repite el envío,
      // incluso cuando el primer registro se haya cancelado posteriormente.
      // Para dos compras realmente distintas con los mismos datos, el concepto
      // debe diferenciarlas (por ejemplo, añadiendo una referencia).
      const normalizePlanName = (value) => String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase('es');

      const { data: matchingPlans, error: matchingPlansError } = await supabase
        .from('installment_plans')
        .select('id, name, status, created_at')
        .eq('user_id', user.id)
        .eq('total_amount', totalAmount)
        .eq('installments_total', totalInstallments)
        .eq('start_on', String(startOn).slice(0, 10))
        .eq('frequency', frequency)
        .order('created_at', { ascending: false })
        .limit(25);
      if (matchingPlansError) throw matchingPlansError;

      const duplicatePlan = (matchingPlans || []).find((item) => (
        normalizePlanName(item.name) === normalizePlanName(name)
      ));
      if (duplicatePlan) {
        return res.status(409).json({
          error: duplicatePlan.status === 'cancelled'
            ? 'Ya existe un registro anterior de esta misma compra, aunque esté cancelado. Comprueba ese historial antes de crear otro plan. Si es otra compra distinta, añade una referencia al concepto.'
            : 'Ya existe una compra con el mismo concepto, importe, número de cuotas y fecha de inicio. No se ha creado un duplicado.',
          duplicatePlanId: duplicatePlan.id,
          duplicatePlanStatus: duplicatePlan.status,
        });
      }

      const categoryName = validateText(body.categoria, { field: 'La categoría', required: true, maxLength: 80 })
      const categoryId = await findOrCreateCategory(supabase, user.id, categoryName, 'expense')
      const { data: plan, error: planError } = await supabase.from('installment_plans').insert({
        user_id: user.id,
        name,
        total_amount: totalAmount,
        installments_total: totalInstallments,
        start_on: String(startOn).slice(0, 10),
        frequency,
        status: 'active',
        category_id: categoryId,
        payment_method: validateText(body.metodo, { field: 'El método de pago', maxLength: 80 }),
        notes: validateText(body.notas, { field: 'Las notas', maxLength: 1000 }),
        start_date_precision: validateEnum(body.fechaInicioPrecision || 'day', ['day', 'month'], { field: 'La precisión de la fecha de inicio' }),
      }).select('id').single()
      if (planError) throw planError

      let insertedRows = []
      try {
        const history = Array.isArray(body.historialCuotas) ? body.historialCuotas : []
        const rows = history.map((item, index) => normalizeInstallment(item, user.id, plan.id, index + 1))
        if (rows.length) {
          const { data, error: itemsError } = await supabase.from('installments')
            .insert(rows)
            .select('id, user_id, plan_id, installment_number, amount, due_on, paid_on, status, transaction_id, notes, due_date_precision')
          if (itemsError) throw itemsError
          insertedRows = data || []
        }
      } catch (error) {
        await supabase.from('installment_plans').delete().eq('id', plan.id).eq('user_id', user.id)
        throw error
      }

      // Return the committed plan directly from the insert results. A second
      // full-list read here could fail after the writes committed, making the
      // UI show an error even though the purchase had actually been created.
      const created = installmentPlanForUi({
        id: plan.id,
        name,
        total_amount: totalAmount,
        installments_total: totalInstallments,
        start_on: String(startOn).slice(0, 10),
        frequency,
        status: 'active',
        payment_method: validateText(body.metodo, { field: 'El método de pago', maxLength: 80 }),
        notes: validateText(body.notas, { field: 'Las notas', maxLength: 1000 }),
        start_date_precision: validateText(body.fechaInicioPrecision || 'day', { field: 'La precisión de fecha', required: true, maxLength: 20 }),
        categories: { name: categoryName },
      }, insertedRows)
      return res.status(201).json(created)
    }

    if (req.method === 'PATCH') {
      const body = req.body || {}
      const id = validateText(body.id, { field: 'El identificador del plan', required: true, maxLength: 128 })

      const { data: currentPlan, error: readPlanError } = await supabase.from('installment_plans')
        .select('id, name, total_amount, installments_total, start_on, frequency, status, category_id, payment_method, notes, start_date_precision')
        .eq('id', id).eq('user_id', user.id).maybeSingle()
      if (readPlanError) throw readPlanError
      if (!currentPlan) return res.status(404).json({ error: 'No se encontró la compra a cuotas.' })

      const planPatch = {}
      if (body.activo !== undefined) {
        if (typeof body.activo !== 'boolean') throw new ApiValidationError('El estado activo debe ser verdadero o falso.')
        planPatch.status = body.activo ? 'active' : 'paused'
      }
      if (body.concepto !== undefined) {
        planPatch.name = validateText(body.concepto, { field: 'El concepto', required: true, maxLength: 180 })
      }
      if (body.montoTotal !== undefined) {
        planPatch.total_amount = validateMoney(body.montoTotal, { field: 'El importe total' })
      }
      if (body.cuotasTotales !== undefined) {
        const count = Number(body.cuotasTotales)
        if (!Number.isInteger(count) || count < 1 || count > 1200) throw new ApiValidationError('El número de cuotas debe estar entre 1 y 1.200.')
        planPatch.installments_total = count
      }
      if (body.fechaInicio !== undefined) {
        planPatch.start_on = validateDateOnly(body.fechaInicio, { field: 'La fecha de inicio' })
      }
      if (body.frecuenciaPago !== undefined) {
        planPatch.frequency = validateFrequency(body.frecuenciaPago, { field: 'La frecuencia de pago', allowed: ['weekly', 'biweekly', 'monthly', 'quarterly'] })
      }
      if (body.categoria !== undefined) planPatch.category_id = await findOrCreateCategory(supabase, user.id, validateText(body.categoria, { field: 'La categoría', required: true, maxLength: 80 }), 'expense')
      if (body.metodo !== undefined) planPatch.payment_method = validateText(body.metodo, { field: 'El método de pago', maxLength: 80 })
      if (body.notas !== undefined) planPatch.notes = validateText(body.notas, { field: 'Las notas', maxLength: 1000 })
      if (body.fechaInicioPrecision !== undefined) planPatch.start_date_precision = validateEnum(body.fechaInicioPrecision, ['day', 'month'], { field: 'La precisión de la fecha de inicio' })

      let currentInstallments = []
      if (Array.isArray(body.historialCuotas)) {
        if (body.historialCuotas.length > 1200 ||
            body.historialCuotas.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
          throw new ApiValidationError('El calendario de cuotas no tiene un formato válido.')
        }
        const { data, error } = await supabase.from('installments')
          .select('id, installment_number, amount, due_on, paid_on, status, transaction_id')
          .eq('user_id', user.id).eq('plan_id', id)
          .order('installment_number', { ascending: true })
        if (error) throw error
        currentInstallments = data || []

        const totalAmount = Number(planPatch.total_amount ?? currentPlan.total_amount)
        const totalInstallments = Number(planPatch.installments_total ?? currentPlan.installments_total)
        if (body.historialCuotas.length !== totalInstallments) {
          return res.status(400).json({ error: 'El calendario debe contener exactamente el número de cuotas indicado.' })
        }

        let rows
        try {
          rows = body.historialCuotas.map((item, index) => normalizeInstallment(item, user.id, id, index + 1))
        } catch (error) {
          return res.status(400).json({ error: error.message })
        }
        if (rows.some((row, index) => row.installment_number !== index + 1)) {
          return res.status(400).json({ error: 'El calendario debe numerar las cuotas de forma consecutiva.' })
        }
        const scheduledCents = rows.reduce((sum, row) => sum + toCents(row.amount), 0)
        if (scheduledCents !== toCents(totalAmount)) {
          return res.status(400).json({ error: 'La suma de las cuotas no coincide con el importe total de la compra.' })
        }

        const currentByNumber = new Map(currentInstallments.map((item) => [item.installment_number, item]))
        for (const row of rows) {
          const previous = currentByNumber.get(row.installment_number)
          if (!previous) continue
          const protectedRow = Boolean(previous.transaction_id) || previous.status === 'paid'
          if (protectedRow && (
            toCents(previous.amount) !== toCents(row.amount)
            || String(previous.due_on).slice(0, 10) !== row.due_on
            || previous.status !== row.status
            || String(previous.paid_on || '') !== String(row.paid_on || '')
          )) {
            return res.status(409).json({ error: `La cuota ${row.installment_number} ya está pagada o vinculada a un movimiento y no se puede alterar.` })
          }
        }
        const requestedNumbers = new Set(rows.map((row) => row.installment_number))
        const protectedRemoved = currentInstallments.find((item) => (
          !requestedNumbers.has(item.installment_number) && (item.status === 'paid' || item.transaction_id)
        ))
        if (protectedRemoved) {
          return res.status(409).json({ error: `No puedes eliminar la cuota ${protectedRemoved.installment_number} porque ya está pagada o vinculada a un movimiento.` })
        }

        for (const row of rows) {
          const previous = currentByNumber.get(row.installment_number)
          const result = previous
            ? await supabase.from('installments').update(row)
                .eq('id', previous.id).eq('user_id', user.id).eq('plan_id', id)
            : await supabase.from('installments').insert(row)
          if (result.error) throw result.error
        }

        const removeIds = currentInstallments
          .filter((item) => !requestedNumbers.has(item.installment_number))
          .map((item) => item.id)
        if (removeIds.length) {
          const { error } = await supabase.from('installments').delete()
            .eq('user_id', user.id).eq('plan_id', id).in('id', removeIds)
          if (error) throw error
        }
      }

      if (Object.keys(planPatch).length) {
        const { error } = await supabase.from('installment_plans')
          .update({ ...planPatch, updated_at: new Date().toISOString() })
          .eq('id', id).eq('user_id', user.id)
        if (error) throw error
      }

      const allPlans = await readPlans(supabase, user.id)
      return res.status(200).json(allPlans.find((item) => item.id === id) || { success: true, id })
    }

    if (req.method === 'DELETE') {
      const id = validateText(req.body?.id, { field: 'El identificador del plan', required: true, maxLength: 128 })
      const { data, error } = await supabase.from('installment_plans')
        .update({ status: 'cancelled' }).eq('id', id).eq('user_id', user.id).select('id').maybeSingle()
      if (error) throw error
      if (!data) return res.status(404).json({ error: 'No se encontró el plan de cuotas.' })
      return res.status(200).json({ success: true, id })
    }

    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    return res.status(405).json({ error: 'Método no permitido.' })
  } catch (error) {
    return sendApiError(res, error, 'No se pudo completar la operación de cuotas.')
  }
}
