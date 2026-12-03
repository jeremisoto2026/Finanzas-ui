import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('Ajustes ofrece controles de privacidad y exportación de datos', async () => {
  const [settings, component] = await Promise.all([
    read('../src/pages/Ajustes.jsx'),
    read('../src/components/AccountDataPrivacySettings.jsx'),
  ])
  assert.match(settings, /AccountDataPrivacySettings/)
  assert.match(component, /finanzas-account-export/)
  assert.match(component, /EXPORT_TABLES/)
  assert.match(component, /No se ha generado un archivo parcial/)
  assert.doesNotMatch(component, /service_role|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY/)
})

test('la eliminación exige frase y correo coincidente y solo llama a la función protegida', async () => {
  const [component, edge, config] = await Promise.all([
    read('../src/components/AccountDataPrivacySettings.jsx'),
    read('../supabase/functions/delete-account/index.ts'),
    read('../supabase/config.toml'),
  ])
  assert.match(component, /ELIMINAR MI CUENTA/)
  assert.match(component, /confirmationEmail: email\.trim\(\)/)
  assert.match(component, /functions\.invoke\('delete-account'/)
  assert.match(edge, /auth\.getUser\(token\)/)
  assert.match(edge, /auth_time/)
  assert.match(edge, /15 \* 60/)
  assert.match(edge, /confirmationPhrase !== "ELIMINAR MI CUENTA"/)
  assert.match(edge, /confirmationEmail\.trim\(\)\.toLocaleLowerCase/)
  assert.match(edge, /auth\.admin\.deleteUser\(userId\)/)
  assert.match(edge, /SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(config, /\[functions\.delete-account\]/)
  assert.match(config, /verify_jwt = false/)
})

test('la eliminación limpia primero los registros dependientes del libro mayor', async () => {
  const edge = await read('../supabase/functions/delete-account/index.ts')
  const capture = edge.indexOf('"notification_capture_events"')
  const records = edge.indexOf('"fixed_payment_records"')
  const transactions = edge.indexOf('"transactions"')
  const accounts = edge.indexOf('"accounts"')
  const profile = edge.indexOf('from("profiles").delete()')
  const authUser = edge.indexOf('auth.admin.deleteUser(userId)')
  assert.ok(capture >= 0 && capture < transactions)
  assert.ok(records >= 0 && records < transactions)
  assert.ok(transactions < accounts)
  assert.ok(accounts < profile)
  assert.ok(profile < authUser)
})
