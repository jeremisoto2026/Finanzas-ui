import test from 'node:test'
import assert from 'node:assert/strict'
import { reinforceMerchantRuleFromConfirmation } from '../src/lib/merchant-rule-learning.js'

function createSupabaseMock(
  result = { data: { confidence: 0.75 }, error: null },
) {
  const calls = []
  return {
    calls,
    rpc: async (name, args) => {
      calls.push({ name, args })
      if (result instanceof Error) throw result
      return result
    },
  }
}

test('al confirmar envía la clave normalizada del comercio y la categoría elegida', async () => {
  const supabase = createSupabaseMock()
  const rule = await reinforceMerchantRuleFromConfirmation({
    supabase,
    merchant: '  Compra tarjeta   Mercadona 1234 ',
    categoryId: 'cat-1',
  })
  assert.deepEqual(rule, { confidence: 0.75 })
  assert.equal(supabase.calls.length, 1)
  assert.equal(supabase.calls[0].name, 'reinforce_merchant_category_rule')
  assert.deepEqual(supabase.calls[0].args, {
    p_merchant_key: 'MERCADONA',
    p_merchant_name: 'Compra tarjeta Mercadona 1234',
    p_category_id: 'cat-1',
  })
})

test('no llama a la base de datos sin categoría o sin comercio reconocible', async () => {
  const supabase = createSupabaseMock()
  assert.equal(
    await reinforceMerchantRuleFromConfirmation({
      supabase,
      merchant: 'Mercadona',
      categoryId: null,
    }),
    null,
  )
  assert.equal(
    await reinforceMerchantRuleFromConfirmation({
      supabase,
      merchant: ' 1234 ',
      categoryId: 'cat-1',
    }),
    null,
  )
  assert.equal(supabase.calls.length, 0)
})

test('un fallo al aprender la regla no interrumpe la confirmación del gasto', async () => {
  const failing = createSupabaseMock({ data: null, error: { message: 'rls' } })
  assert.equal(
    await reinforceMerchantRuleFromConfirmation({
      supabase: failing,
      merchant: 'Repsol',
      categoryId: 'cat-2',
    }),
    null,
  )
  const throwing = createSupabaseMock(new Error('network'))
  assert.equal(
    await reinforceMerchantRuleFromConfirmation({
      supabase: throwing,
      merchant: 'Repsol',
      categoryId: 'cat-2',
    }),
    null,
  )
})

test('al cambiar la categoría de un gasto a mano refuerza la regla con la nueva', async () => {
  const { learnMerchantCategoryFromEdit } =
    await import('../src/lib/merchant-rule-learning.js')
  const calls = []
  const supabase = {
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: [
            { id: 'cat-ocio', name: 'Ocio', direction: 'expense' },
            { id: 'cat-super', name: 'Supermercado', direction: 'expense' },
          ],
          error: null,
        }),
      }),
    }),
    rpc: async (name, args) => {
      calls.push({ name, args })
      return { data: { confidence: 0.9 }, error: null }
    },
  }
  await learnMerchantCategoryFromEdit({
    supabase,
    merchant: 'Mercadona',
    previousCategory: 'Ocio',
    nextCategory: ' supermercado ',
  })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].args.p_category_id, 'cat-super')

  // Sin cambio de categoría no se aprende nada.
  await learnMerchantCategoryFromEdit({
    supabase,
    merchant: 'Mercadona',
    previousCategory: 'Ocio',
    nextCategory: 'Ocio',
  })
  assert.equal(calls.length, 1)
})
