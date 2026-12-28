import { forwardManagementWrite } from '../server/edge-management-write.js'
import { handleCors } from '../server/cors.js'
import { createAuthenticatedClient, sendApiError } from '../server/supabase.js'
import { loadPortfolio } from '../src/lib/portfolio.js'

// Inversiones y compraventa. Las lecturas usan la sesión del usuario y RLS; todas
// las escrituras van a la Edge Function compartida con Android.
export default async function handler(req, res) {
  if (handleCors(req, res)) return
  res.setHeader('Cache-Control', 'no-store')
  try {
    const { supabase, user } = await createAuthenticatedClient(req)
    if (await forwardManagementWrite(req, res, '/api/patrimonio')) return
    if (req.method !== 'GET')
      return res.status(405).json({ error: 'Método no permitido.' })
    return res.status(200).json(await loadPortfolio(supabase, user.id))
  } catch (error) {
    return sendApiError(res, error, 'No se pudo cargar tu patrimonio.')
  }
}
