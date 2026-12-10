/**
 * Backward-compatible Vercel adapter for management writes.
 * The authenticated Supabase Edge Function owns validation, rate limiting,
 * authorization and the financial write implementation for these resources.
 */
const QUERY_RESOURCES = new Set(['reservations', 'transfers'])

export async function forwardManagementWrite(req, res, path) {
  const method = String(req.method || '').toUpperCase()
  if (!['POST', 'PATCH', 'DELETE'].includes(method)) return false

  const authorization = req.headers?.authorization || req.headers?.Authorization
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!authorization || !url || !key) {
    const error = new Error('No se pudo preparar la operación financiera segura.')
    error.statusCode = authorization ? 500 : 401
    throw error
  }

  // Writes take their fields from the body. The query string may only add the record id
  // (DELETE /api/x?id=…) and pick a known sub-resource (?resource=reservations), so URLs
  // cannot inject other write fields.
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body
    : {}
  const payload = { ...body }
  const queryId = typeof req.query?.id === 'string' ? req.query.id : undefined
  if (queryId !== undefined && payload.id === undefined) payload.id = queryId
  const queryResource = typeof req.query?.resource === 'string' ? req.query.resource : undefined
  if (QUERY_RESOURCES.has(queryResource) && payload.resource === undefined) payload.resource = queryResource

  let response
  try {
    response = await fetch(url.replace(/\/$/, '') + '/functions/v1/finance-management-write', {
      method: 'POST',
      headers: {
        Authorization: authorization,
        apikey: key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ path, method, body: payload }),
    })
  } catch {
    const error = new Error('No se pudo conectar con el servicio financiero seguro.')
    error.statusCode = 502
    throw error
  }

  let result
  try {
    result = await response.json()
  } catch {
    result = { error: 'El servicio financiero devolvió una respuesta no válida.' }
  }
  res.setHeader('Cache-Control', 'no-store')
  return res.status(response.status).json(result)
}
