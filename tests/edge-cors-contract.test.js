import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('all browser-facing Edge Functions use the shared environment-driven CORS allowlist', async () => {
  const paths = [
    '../supabase/functions/finance-ai-lab/index.ts',
    '../supabase/functions/finance-dashboard-read/index.ts',
    '../supabase/functions/finance-management-write/index.ts',
    '../supabase/functions/notification-capture-sync/index.ts',
  ]
  for (const path of paths) {
    const source = await read(path)
    assert.match(source, /\.\.?\/\_shared\/cors\.ts|\.\.\/\_shared\/cors\.ts/)
    assert.doesNotMatch(
      source,
      /Access-Control-Allow-Origin["']?\s*:\s*["']\*["']/,
    )
    assert.doesNotMatch(source, /origin\s*\|\|\s*["']\*["']/)
  }
})

test('the Deno CORS helper never reflects an origin outside its configured allowlist', async () => {
  const source = await read('../supabase/functions/_shared/cors.ts')
  assert.match(source, /CORS_ALLOWED_ORIGINS/)
  assert.match(source, /isAllowedOrigin\(origin\)/)
  assert.match(
    source,
    /if \(isAllowedOrigin\(origin\)\) headers\["Access-Control-Allow-Origin"\] = origin/,
  )
  assert.match(source, /status: 403/)
  assert.match(source, /capacitor:\/\/localhost/)
  assert.match(source, /https:\/\/localhost/)
})
