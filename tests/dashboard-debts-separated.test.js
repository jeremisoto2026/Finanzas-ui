import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('Inicio separa lo que deben al usuario de lo que debe y aplica colores distintos', () => {
  const source = read('src/components/dashboard/ResumenObligaciones.jsx')
  assert.match(source, /label: 'Te deben', value: euro\(summary\.receivable\)/)
  assert.match(source, /amountClass: 'text-emerald-300'/)
  assert.match(source, /label: 'Debes', value: euro\(summary\.payable\)/)
  assert.match(source, /amountClass: 'text-rose-300'/)
  assert.match(source, /card\.splitValues\.map/)
  assert.doesNotMatch(source, /value: euro\(summary\.receivable \+ summary\.payable\)/)
})
