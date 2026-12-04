import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('Preview documents and enforces BBVA/Revolut-only capture', () => {
  const docs = read('../docs/android-notification-capture.md')
  const parser = read('../android/app/src/main/java/com/finanzas/companion/NotificationParser.kt')
  const edge = read('../supabase/functions/notification-capture-sync/index.ts')

  assert.match(docs, /únicamente de Revolut y BBVA/)
  assert.match(docs, /Google Wallet está excluida de la detección/)
  assert.match(parser, /"GOOGLE_WALLET", "google_wallet" -> null/)
  assert.match(edge, /Google Wallet no está autorizada como fuente de capturas/)
  assert.match(edge, /const autoPost = false/)
})
