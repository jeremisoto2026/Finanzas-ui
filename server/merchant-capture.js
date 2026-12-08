import { handleMerchantResourceRequest } from '../src/lib/merchant-resources.js'

// Vercel adapter. The logic lives in src/lib/merchant-resources.js and is shared with the
// Android adapter in src/lib/supabase.js (task 7.5), so both platforms behave the same.
export async function handleMerchantResource(req, res, supabase, user) {
  const result = await handleMerchantResourceRequest({
    resource: String(req.query?.resource || ''),
    method: req.method,
    body: req.body,
    supabase,
    userId: user.id,
  })
  if (!result) return false
  for (const [name, value] of Object.entries(result.headers || {})) res.setHeader(name, value)
  res.status(result.status).json(result.body)
  return true
}
