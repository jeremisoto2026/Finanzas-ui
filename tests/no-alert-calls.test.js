import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sourceRoot = resolve(projectRoot, 'src')
const sourceExtensions = /\.(?:[cm]?js|jsx|ts|tsx)$/

async function listSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = resolve(directory, entry.name)
      if (entry.isDirectory()) return listSourceFiles(fullPath)
      return entry.isFile() && sourceExtensions.test(entry.name)
        ? [fullPath]
        : []
    }),
  )
  return nested.flat()
}

test('src no contiene llamadas a alert()', async () => {
  const files = await listSourceFiles(sourceRoot)
  const offenders = []

  for (const file of files) {
    const source = await readFile(file, 'utf8')
    if (/\balert\s*\(/.test(source)) {
      offenders.push(relative(projectRoot, file))
    }
  }

  assert.deepEqual(
    offenders,
    [],
    'Sustituye los avisos nativos por los componentes accesibles de la aplicación.',
  )
})
