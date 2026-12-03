import { createClient } from '@supabase/supabase-js'

export function createAuthenticatedClient(req) {
  const authorization = req.headers?.authorization || req.headers?.Authorization
  const token = typeof authorization === 'string' && authorization.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : ''

  if (!token) {
    const error = new Error('Debes iniciar sesión para acceder a tus datos.')
    error.statusCode = 401
    throw error
  }

  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('La conexión de Supabase no está configurada en este entorno.')

  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })

  return supabase.auth.getUser(token).then(({ data, error }) => {
    if (error || !data?.user) {
      const authError = new Error('La sesión no es válida o ha caducado.')
      authError.statusCode = 401
      throw authError
    }
    return { supabase, user: data.user }
  })
}

const POSTGRES_HTTP_STATUS = {
  '22003': 400,
  '22P02': 400,
  '23502': 400,
  '23503': 409,
  '23505': 409,
  '23514': 400,
  '42501': 403,
}

export function sendApiError(res, error, fallback = 'No se pudo completar la operación.') {
  const status = error?.statusCode || POSTGRES_HTTP_STATUS[error?.code] || 500
  if (status >= 500) console.error('Error de API de Finanzas-ui:', error)

  let message = fallback
  if (error?.statusCode && status < 500) {
    message = error.message || 'Los datos enviados no son válidos.'
  } else if (error?.code === '23505') {
    message = 'Ya existe un registro con esos datos. Comprueba el historial antes de volver a intentarlo.'
  } else if (error?.code === '23503') {
    message = 'No se puede completar la operación porque el registro está relacionado con otros datos.'
  } else if ([400, 403].includes(status)) {
    message = status === 403
      ? 'No tienes permiso para realizar esta operación.'
      : 'Los datos enviados no cumplen los requisitos.'
  }

  return res.status(status).json({ error: message })
}

function normalizeCategoryName(value) {
  return String(value || '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

export async function findOrCreateCategory(supabase, userId, label, direction = 'both') {
  const name = String(label || '').normalize('NFKC').trim().replace(/\s+/g, ' ')
  if (!name) return null
  const normalizedName = normalizeCategoryName(name)

  const findExisting = async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, direction')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
    if (error) throw error
    return (data || []).find((row) => normalizeCategoryName(row.name) === normalizedName) || null
  }

  const ensureDirection = async (category) => {
    if (!category) return null
    if (category.direction !== direction && category.direction !== 'both') {
      const { error } = await supabase.from('categories')
        .update({ direction: 'both' })
        .eq('id', category.id)
        .eq('user_id', userId)
      if (error) throw error
    }
    return category.id
  }

  const found = await findExisting()
  if (found) return ensureDirection(found)

  const { data: created, error: createError } = await supabase
    .from('categories')
    .insert({ user_id: userId, name, direction })
    .select('id')
    .single()
  if (createError) {
    if (createError.code === '23505') {
      const retry = await findExisting()
      if (retry) return ensureDirection(retry)
    }
    throw createError
  }
  return created.id
}

export async function findOwnedAccountId(supabase, userId, accountId) {
  const id = String(accountId || '').trim()
  if (!id) {
    const error = new Error('Selecciona una cuenta antes de guardar el movimiento.')
    error.statusCode = 400
    throw error
  }

  const { data, error: lookupError } = await supabase
    .from('accounts')
    .select('id')
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle()
  if (lookupError) throw lookupError
  if (!data?.id) {
    const error = new Error('La cuenta seleccionada no existe o no pertenece a tu usuario.')
    error.statusCode = 400
    throw error
  }
  return data.id
}

export async function findOrCreateAccount(supabase, userId, label) {
  const name = String(label || 'Sin asignar').trim() || 'Sin asignar'
  const { data: found, error: findError } = await supabase
    .from('accounts').select('id').eq('user_id', userId).eq('name', name).maybeSingle()
  if (findError) throw findError
  if (found) return found.id

  const { data: created, error: createError } = await supabase
    .from('accounts')
    .insert({ user_id: userId, name, opening_balance: 0, opening_balance_date: new Date().toISOString().slice(0, 10) })
    .select('id')
    .single()
  if (createError) {
    if (createError.code === '23505') {
      const { data: retry, error: retryError } = await supabase
        .from('accounts').select('id').eq('user_id', userId).eq('name', name).single()
      if (retryError) throw retryError
      return retry.id
    }
    throw createError
  }
  return created.id
}
