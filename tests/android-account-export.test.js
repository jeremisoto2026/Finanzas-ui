import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('Android saves account exports and posts a native completion notification', () => {
  const activity = read(
    '../android/app/src/main/java/com/finanzas/companion/MainActivity.kt',
  )
  const plugin = read(
    '../android/app/src/main/java/com/finanzas/companion/AccountExportPlugin.kt',
  )
  const manifest = read('../android/app/src/main/AndroidManifest.xml')
  const helper = read('../src/lib/account-export-download.js')
  const screen = read('../src/components/AccountDataPrivacySettings.jsx')

  assert.ok(
    activity.includes('registerPlugin(AccountExportPlugin::class.java)'),
  )
  assert.ok(plugin.includes('@CapacitorPlugin(name = "AccountExport")'))
  assert.ok(plugin.includes('MediaStore.Downloads.EXTERNAL_CONTENT_URI'))
  assert.ok(
    plugin.includes(
      '"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"',
    ),
  )
  assert.ok(plugin.includes('MediaStore.MediaColumns.IS_PENDING'))
  assert.ok(plugin.includes('NotificationChannel'))
  assert.ok(plugin.includes('NotificationCompat.Builder'))
  assert.ok(plugin.includes('.setContentTitle("Descarga completada")'))
  assert.ok(plugin.includes('Intent(Intent.ACTION_VIEW)'))
  assert.ok(plugin.includes('areNotificationsEnabled()'))
  assert.ok(plugin.includes('.put("notificationShown", notificationShown)'))
  assert.ok(manifest.includes('android.permission.POST_NOTIFICATIONS'))
  assert.ok(helper.includes('Capacitor.isNativePlatform()'))
  assert.ok(helper.includes('AccountExport.save('))
  assert.ok(
    helper.includes('notificationShown: result.notificationShown === true'),
  )
  assert.ok(screen.includes('await downloadAccountExport'))
  assert.ok(screen.includes('CSV guardado en Descargas/Finanzas'))
  assert.ok(screen.includes('JSON guardado en Descargas/Finanzas'))
  assert.ok(screen.includes('Android no pudo mostrar el aviso'))
})
