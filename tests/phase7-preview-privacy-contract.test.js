import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('bank notification text is fail-closed and redacted at local and server boundaries', () => {
  const consent = read('../android/app/src/main/java/com/finanzas/companion/AiProcessingConsentStore.kt')
  const privacy = read('../android/app/src/main/java/com/finanzas/companion/NotificationPrivacySettingsStore.kt')
  const redactor = read('../android/app/src/main/java/com/finanzas/companion/NotificationRedactor.kt')
  const worker = read('../android/app/src/main/java/com/finanzas/companion/NotificationCaptureSyncWorker.kt')
  const captures = read('../android/app/src/main/java/com/finanzas/companion/CaptureStore.kt')
  const incomes = read('../android/app/src/main/java/com/finanzas/companion/IncomeCaptureStore.kt')
  const edge = read('../supabase/functions/notification-capture-sync/index.ts')

  assert.match(consent, /fun isEnabled\(\): Boolean = encrypted\.getString\(KEY\) == "true"/)
  assert.match(privacy, /\?: true/)
  assert.match(redactor, /\[CUENTA\]/)
  assert.match(redactor, /\[TARJETA\]/)
  assert.match(worker, /AiProcessingConsentStore\(applicationContext\)\.isEnabled\(\)/)
  assert.match(worker, /if \(canSendNotificationText\) put\("notificationText"/)
  assert.match(captures, /NotificationRedactor\.redact\(item\.optString\("rawNotificationText"\)/)
  assert.match(incomes, /NotificationRedactor\.redact\(item\.optString\("rawNotificationText"\)/)
  assert.match(edge, /import \{ redactNotificationText \}/)
  assert.equal((edge.match(/notificationText: redactNotificationText\(item\.notificationText\)/g) || []).length, 2)
})
