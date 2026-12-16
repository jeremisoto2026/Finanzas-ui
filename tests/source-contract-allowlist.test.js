import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const testsRoot = resolve(projectRoot, 'tests')
const guardPath = fileURLToPath(import.meta.url)
const justifiedContracts = new Set([
  'tests/android-native-integration.test.js',
  'tests/notification-automation-safety.test.js',
  'tests/edge-cors-contract.test.js',
  'tests/rate-limit-contract.test.js',
  'tests/debt-account-ledger.test.js',
  'tests/api-client-contract.test.js',
  'tests/supabase-config.test.js',
  'tests/dark-theme-contrast.test.js',
  'tests/no-alert-calls.test.js',
  'tests/pagination-contract.test.js',
  'tests/android-account-export.test.js',
  'tests/android-capacitor-plugins.test.js',
  'tests/merchant-normalization-cases.test.js',
  'tests/account-privacy-contract.test.js',
  'tests/error-reporting.test.js',
  'tests/security-audit-hardening.test.js',
  'tests/legal-pages.test.js',
])

async function collectTestFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(entries.map(async (entry) => {
    const fullPath = resolve(directory, entry.name)
    if (entry.isDirectory()) return collectTestFiles(fullPath)
    return entry.isFile() && entry.name.endsWith('.test.js') ? [fullPath] : []
  }))
  return nested.flat()
}

test('los tests nuevos no inspeccionan código de producción como texto sin justificación', async () => {
  const files = await collectTestFiles(testsRoot)
  const offenders = []
  for (const file of files) {
    if (file === guardPath) continue
    const source = await readFile(file, 'utf8')
    if (/\b(?:readFileSync|readFile)\s*\(/.test(source)) {
      const relativePath = relative(projectRoot, file).replaceAll('\\', '/')
      if (!justifiedContracts.has(relativePath)) offenders.push(relativePath)
    }
  }
  assert.deepEqual(
    offenders,
    [],
    'Documenta la excepción en docs/TESTING.md o sustituye la lectura de fuente por una prueba de comportamiento.',
  )
})
