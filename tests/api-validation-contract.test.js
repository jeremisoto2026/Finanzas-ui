import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('all financial write APIs use shared validators for untrusted payloads', async () => {
  const paths = [
    '../api/gastos.js', '../api/ingresos.js', '../api/cuentas.js', '../api/deudas.js',
    '../api/compromisos.js', '../api/pagos-fijos.js', '../api/compras-cuotas.js',
    '../api/presupuestos.js',
  ]
  for (const path of paths) {
    const source = await read(path)
    assert.match(source, /server\/validation\.js/)
    assert.match(source, /validateText\(/)
  }
  const [expenses, incomes] = await Promise.all([read('../api/gastos.js'), read('../api/ingresos.js')])
  for (const source of [expenses, incomes]) {
    assert.match(source, /validateMoney\(body\.monto/)
    assert.match(source, /validateIdempotencyKey\(body\.idempotencyKey\)/)
    assert.match(source, /validateText\(body\.metodo/)
  }
})

test('shared validators enforce numeric(14,2), string lengths, strict dates and enums', async () => {
  const source = await read('../server/validation.js')
  assert.match(source, /MAX_MONEY_AMOUNT = 999999999999\.99/)
  assert.match(source, /Number\.isSafeInteger\(cents\)/)
  assert.match(source, /maxLength = 180/)
  assert.match(source, /validateDateOnly/)
  assert.match(source, /validateEnum/)
  assert.match(source, /validateIdempotencyKey/)
})

test('Postgres check, overflow and uniqueness errors map to safe client statuses', async () => {
  const source = await read('../server/supabase.js')
  assert.match(source, /'23514': 400/)
  assert.match(source, /'22003': 400/)
  assert.match(source, /'23505': 409/)
})
