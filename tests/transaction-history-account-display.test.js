import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(resolve(root, path), 'utf8')

test('Expense and income lists show the linked account without wide duplicate tables', () => {
  const expenses = read('src/components/gastos/TablaGastos.jsx')
  const incomes = read('src/components/ingresos/TablaIngresos.jsx')
  const finance = read('server/finance.js')
  const expenseApi = read('api/gastos.js')
  const incomeApi = read('api/ingresos.js')

  assert.match(expenses, /aria-label="Todos los gastos"/)
  assert.match(expenses, /gasto\.cuenta/)
  assert.match(expenses, /aria-label="Cuenta de salida"/)
  assert.match(expenses, /Sin cuenta registrada/)
  assert.match(expenses, /gastosFiltrados\.map/)
  assert.match(expenses, /−€\{Number\(gasto\.monto \|\| 0\)\.toFixed\(2\)\}/)
  assert.doesNotMatch(expenses, /min-w-\[1040px\]/)
  assert.doesNotMatch(expenses, /overflow-x-auto overscroll-x-contain/)

  assert.match(incomes, /aria-label="Todos los ingresos"/)
  assert.match(incomes, /ingreso\.cuenta/)
  assert.match(incomes, /aria-label="Cuenta de entrada"/)
  assert.match(incomes, /Sin cuenta registrada/)
  assert.match(incomes, /ingresosFiltrados\.map/)
  assert.match(incomes, /\+€\{Number\(ingreso\.monto \|\| 0\)\.toFixed\(2\)\}/)
  assert.match(incomes, /Fijo/)
  assert.match(incomes, /Variable/)
  assert.doesNotMatch(incomes, /min-w-\[1040px\]/)
  assert.doesNotMatch(incomes, /overflow-x-auto overscroll-x-contain/)

  assert.match(finance, /cuenta: row\.accounts\?\.name \|\| ''/)
  assert.match(finance, /cuentaId: row\.account_id \|\| null/)
  assert.match(expenseApi, /accounts\(name\)/)
  assert.match(incomeApi, /accounts\(name\)/)
})
