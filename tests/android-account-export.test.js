import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('Android registers the native AccountExport plugin used by the privacy screen', () => {
  const activity = read('../android/app/src/main/java/com/finanzas/companion/MainActivity.kt')
  const plugin = read('../android/app/src/main/java/com/finanzas/companion/AccountExportPlugin.kt')
  const manifest = read('../android/app/src/main/AndroidManifest.xml')
  const helper = read('../src/lib/account-export-download.js')
  const screen = read('../src/components/AccountDataPrivacySettings.jsx')

  assert.match(activity, /registerPlugin\\(AccountExportPlugin::class\\.java\\)/)
  assert.match(plugin, /@CapacitorPlugin\\(name = "AccountExport"\\)/)
  assert.match(plugin, /MediaStore\\.Downloads\\.EXTERNAL_CONTENT_URI/)
  assert.match(plugin, /IS_PENDING/)
  assert.match(plugin, /call\\.resolve\\(\\s*JSObject\\(\\)\\s*\\.put\\("success", true\\)/)
  assert.match(plugin, /NotificationChannel/)
  assert.match(plugin, /NotificationCompat\\.Builder/)
  assert.match(plugin, /setContentTitle\\("Descarga completada"\\)/)
  assert.match(plugin, /Intent\\(Intent\\.ACTION_VIEW\\)/)
  assert.match(plugin, /areNotificationsEnabled\\(\\)/)
  assert.match(plugin, /notificationShown/)
  assert.match(manifest, /android\\.permission\\.POST_NOTIFICATIONS/)
  assert.match(helper, /Capacitor\\.isNativePlatform\\(\\)/)
  assert.match(helper, /AccountExport\\.save\\(/)
  assert.match(screen, /await downloadAccountExport/)
  assert.match(screen, /CSV guardado en Descargas\\/Finanzas/)
  assert.match(screen, /JSON guardado en Descargas\\/Finanzas/)
})
