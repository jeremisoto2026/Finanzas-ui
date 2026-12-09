import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import ReactTestRenderer from 'react-test-renderer'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createServer } from 'vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

test('GastosProvider mantiene la identidad del contexto si sus datos no cambian', async () => {
  const previousSupabaseUrl = process.env.VITE_SUPABASE_URL
  const previousSupabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  process.env.VITE_SUPABASE_URL = 'https://unit-test.supabase.co'
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_unit_test_key'

  const vite = await createServer({
    configFile: resolve(projectRoot, 'vite.config.js'),
    root: projectRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })

  let renderer
  let queryClient

  try {
    const { GastosProvider, useGastos } = await vite.ssrLoadModule(
      '/src/contexts/GastosContext.jsx',
    )
    const snapshots = []
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { enabled: false, retry: false },
      },
    })

    function ContextSnapshot({ revision }) {
      const value = useGastos()
      snapshots.push({ revision, value })
      return null
    }

    function Harness({ revision }) {
      return React.createElement(
        QueryClientProvider,
        { client: queryClient },
        React.createElement(
          GastosProvider,
          null,
          React.createElement(ContextSnapshot, { revision }),
        ),
      )
    }

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        React.createElement(Harness, { revision: 0 }),
      )
    })

    const initialValue = snapshots.at(-1)?.value
    assert.ok(initialValue, 'GastosProvider debe publicar el contexto')

    await ReactTestRenderer.act(async () => {
      renderer.update(React.createElement(Harness, { revision: 1 }))
    })

    const unchangedValue = snapshots.at(-1)?.value
    assert.strictEqual(
      unchangedValue,
      initialValue,
      'El valor del contexto debe conservar su referencia cuando sus dependencias no cambian',
    )

    const newExpenses = [
      {
        id: 'expense-regression-1',
        fecha: '2026-12-03',
        monto: 5,
        categoria: 'Ropa',
        metodo: 'Tarjeta',
      },
    ]
    await ReactTestRenderer.act(async () => {
      queryClient.setQueryData(['transactions', 'expenses'], newExpenses)
      renderer.update(React.createElement(Harness, { revision: 2 }))
    })

    const updatedValue = snapshots.at(-1)?.value
    assert.notStrictEqual(
      updatedValue,
      initialValue,
      'El valor del contexto debe cambiar cuando cambian los gastos compartidos',
    )
    assert.deepEqual(updatedValue.gastosMensuales, newExpenses)
  } finally {
    renderer?.unmount()
    queryClient?.clear()
    await vite.close()
    if (previousSupabaseUrl === undefined) delete process.env.VITE_SUPABASE_URL
    else process.env.VITE_SUPABASE_URL = previousSupabaseUrl
    if (previousSupabaseKey === undefined)
      delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY
    else process.env.VITE_SUPABASE_PUBLISHABLE_KEY = previousSupabaseKey
  }
})
