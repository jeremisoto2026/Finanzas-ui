import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createSourceReader } from './helpers/source-text.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = createSourceReader(root)

test('las transferencias muestran el dinero libre de reservas y avisan antes de enviar', () => {
  const page = read('src/pages/Transferencias.jsx')
  assert.match(page, /\/api\/compromisos\?resource=reservations/)
  assert.match(page, /toCents\(fromAccount\.balance \|\| 0\) - reservedCents/)
  assert.match(page, /if \(exceedsAvailable\) \{/)
  assert.match(page, /Disponible/)
})

test('el motivo real de un fallo de transferencia llega al usuario, y solo ese', () => {
  for (const path of [
    'api/cuentas.js',
    'supabase/functions/finance-management-write/index.ts',
  ]) {
    const source = read(path)
    assert.match(source, /TRANSFER_USER_ERRORS/)
    assert.match(
      source,
      /Saldo disponible insuficiente en la cuenta de origen\./,
    )
    assert.match(source, /code === ['"]P0001['"] && TRANSFER_USER_ERRORS\.has/)
    assert.equal(
      (source.match(/throw transferError\(error\)/g) || []).length,
      2,
    )
  }
})
