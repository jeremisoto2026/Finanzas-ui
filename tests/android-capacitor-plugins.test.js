import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

// Capacitor carga en Android todos los plugins de capacitor.plugins.json de
// una vez: si uno no está compilado en la APK, no se carga ninguno y aparecen
// errores como «"LocalNotifications" plugin is not implemented on android».
// Por eso cada plugin instalado con código Android debe estar en Gradle.

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const settings = readFileSync('android/settings.gradle.kts', 'utf8')
const appBuild = readFileSync('android/app/build.gradle.kts', 'utf8')

const nativePlugins = Object.keys(pkg.dependencies || {}).filter(
  (name) =>
    name.startsWith('@capacitor/') &&
    !['@capacitor/core', '@capacitor/android', '@capacitor/cli'].includes(
      name,
    ) &&
    existsSync(`node_modules/${name}/android`),
)

test('cada plugin nativo de Capacitor está incluido en el proyecto Android', () => {
  assert.ok(nativePlugins.length > 0)
  for (const name of nativePlugins) {
    const project = ':capacitor-' + name.replace('@capacitor/', '')
    assert.ok(
      settings.includes(`include("${project}")`) &&
        settings.includes(`node_modules/${name}/android`),
      `${name} falta en android/settings.gradle.kts`,
    )
    assert.ok(
      appBuild.includes(`implementation(project("${project}"))`),
      `${name} falta en las dependencias de android/app/build.gradle.kts`,
    )
  }
})
