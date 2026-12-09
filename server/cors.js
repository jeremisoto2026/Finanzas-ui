const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://localhost:4173',
])

function allowedOriginPatterns() {
  const configured = String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
  return [...DEFAULT_ALLOWED_ORIGINS, ...configured]
}

function matchesOrigin(origin, pattern) {
  if (!pattern.includes('*')) return origin === pattern
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/.]+')
  return new RegExp(`^${escaped}$`).test(origin)
}

export function isAllowedOrigin(origin) {
  return Boolean(origin) && allowedOriginPatterns().some((pattern) => matchesOrigin(origin, pattern))
}

// CORS is not authentication: all protected routes still verify the Supabase
// JWT and rely on RLS. Origins are exact or explicitly configured patterns.
export function handleCors(req, res) {
  const origin = req.headers?.origin || req.headers?.Origin || ''

  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, apikey, x-client-info')
  res.setHeader('Access-Control-Max-Age', '86400')

  if (origin && !isAllowedOrigin(origin)) {
    res.status(403).end()
    return true
  }
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Cache-Control', 'no-store')
    res.status(204).end()
    return true
  }

  return false
}
