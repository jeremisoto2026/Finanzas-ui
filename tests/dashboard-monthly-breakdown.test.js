import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('el resumen mensual separa gasto registrado, presupuesto disponible y obligaciones pendientes', async () => {
  const source = await readFile(new URL('../src/components/dashboard/ResumenMensual.jsx', import.meta.url), 'utf8')
  assert.match(source, /label="Gastos registrados"/)
  assert.match(source, /label: 'Presupuesto disponible'/)
  assert.match(source, /label: 'Pagos fijos pendientes'/)
  assert.match(source, /label: 'Cuotas pendientes'/)
  assert.match(source, /Compromisos pendientes/)
  assert.match(source, /forecast\.fixedPending \+ forecast\.installmentPending/)
  assert.match(source, /amount=\{euro\(totals\.expenses\)\}/)
  assert.match(source, /El presupuesto disponible se muestra por separado/)
})
