import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('all financial collection endpoints fetch every PostgREST page', async () => {
  const paths = [
    '../api/gastos.js',
    '../api/ingresos.js',
    '../api/deudas.js',
    '../api/compromisos.js',
    '../api/cuentas.js',
    '../api/cerrar-mes.js',
    '../api/pagos-fijos.js',
    '../api/compras-cuotas.js',
    '../api/presupuestos.js',
  ]
  for (const path of paths) {
    const source = await read(path)
    assert.match(
      source,
      /fetchAllSupabaseRows/,
      `${path} debe recuperar todas las páginas`,
    )
  }
  const dashboard = await read(
    '../supabase/functions/finance-dashboard-read/index.ts',
  )
  assert.match(dashboard, /async function fetchAllRows/)
  assert.match(dashboard, /\.range\(from, from \+ PAGE_SIZE - 1\)/)
})

test('dashboard and client-side month filters receive complete arrays, never a partial page', async () => {
  const [context, summary, charts, helper] = await Promise.all([
    read('../src/contexts/GastosContext.jsx'),
    read('../src/components/dashboard/ResumenMensual.jsx'),
    read('../src/components/dashboard/GastoPorCategoria.jsx'),
    read('../src/lib/supabase-pagination.js'),
  ])
  assert.match(context, /useQuery\(/)
  assert.match(context, /getGastos\(\{ signal \}\)/)
  assert.match(summary, /getGastos\(\{ signal \}\)/)
  assert.match(summary, /getIngresos\(\{ signal \}\)/)
  assert.match(charts, /useQuery\(/)
  assert.match(charts, /getGastos\(\{ signal \}\)/)
  assert.match(helper, /if \(pageRows\.length < pageSize\) return rows/)
})
