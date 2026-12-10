import test from 'node:test'
import assert from 'node:assert/strict'
import { handleMerchantResourceRequest } from '../src/lib/merchant-resources.js'
import { handleMerchantResource } from '../server/merchant-capture.js'

// Minimal Supabase query-builder double: records every call and resolves with the
// result configured for the table and terminal method.
function createSupabaseDouble(results = {}) {
  const calls = []
  const from = (table) => {
    const call = { table, steps: [] }
    calls.push(call)
    const resolve = (terminal) => {
      const value = results[`${table}.${terminal}`] ?? results[table] ?? { data: null, error: null }
      return Promise.resolve(typeof value === 'function' ? value(call) : value)
    }
    const builder = new Proxy({}, {
      get(_target, name) {
        if (name === 'then') return (onFulfilled, onRejected) => resolve('list').then(onFulfilled, onRejected)
        if (name === 'single' || name === 'maybeSingle') return () => resolve(name)
        return (...args) => {
          call.steps.push([name, ...args])
          return builder
        }
      },
    })
    return builder
  }
  return { calls, from }
}

const ruleRow = {
  id: 'rule-1', merchant_name: 'Mercadona', merchant_key: 'MERCADONA', confidence: 1,
  source: 'user', created_at: '2026-12-06T10:00:00Z', categories: { name: 'Alimentación' },
}

test('GET merchant-rules devuelve las reglas del usuario en el formato de la pantalla', async () => {
  const supabase = createSupabaseDouble({ merchant_category_rules: { data: [ruleRow], error: null } })
  const result = await handleMerchantResourceRequest({ resource: 'merchant-rules', method: 'GET', supabase, userId: 'u1' })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.rules[0], {
    id: 'rule-1', merchantName: 'Mercadona', merchantKey: 'MERCADONA', category: 'Alimentación',
    confidence: 1, source: 'user', createdAt: '2026-12-06T10:00:00Z',
  })
  assert.deepEqual(supabase.calls[0].steps.find((step) => step[0] === 'eq'), ['eq', 'user_id', 'u1'])
})

test('POST merchant-rules crea la regla con la clave normalizada y la categoría del usuario', async () => {
  const supabase = createSupabaseDouble({
    'categories.maybeSingle': { data: { id: 'cat-1', name: 'Alimentación' }, error: null },
    'merchant_category_rules.single': { data: ruleRow, error: null },
  })
  const result = await handleMerchantResourceRequest({
    resource: 'merchant-rules', method: 'post', body: { merchantName: 'Mercadona', category: 'Alimentación' }, supabase, userId: 'u1',
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.rule.merchantKey, 'MERCADONA')
  const upsert = supabase.calls.find((call) => call.table === 'merchant_category_rules').steps.find((step) => step[0] === 'upsert')
  assert.deepEqual(upsert[1], {
    user_id: 'u1', merchant_key: 'MERCADONA', merchant_name: 'Mercadona', category_id: 'cat-1', source: 'user', confidence: 1,
  })
})

test('POST merchant-rules rechaza categorías que no son del usuario', async () => {
  const supabase = createSupabaseDouble({ 'categories.maybeSingle': { data: null, error: null } })
  const result = await handleMerchantResourceRequest({
    resource: 'merchant-rules', method: 'POST', body: { merchantName: 'Mercadona', category: 'Ajena' }, supabase, userId: 'u1',
  })
  assert.equal(result.status, 400)
  assert.equal(supabase.calls.some((call) => call.table === 'merchant_category_rules'), false)
})

test('DELETE merchant-rules borra solo la regla indicada del propio usuario', async () => {
  const supabase = createSupabaseDouble({ merchant_category_rules: { data: null, error: null } })
  const result = await handleMerchantResourceRequest({
    resource: 'merchant-rules', method: 'DELETE', body: { id: 'rule-1' }, supabase, userId: 'u1',
  })
  assert.equal(result.status, 200)
  const steps = supabase.calls[0].steps
  assert.ok(steps.some((step) => step[0] === 'delete'))
  assert.deepEqual(steps.filter((step) => step[0] === 'eq'), [['eq', 'id', 'rule-1'], ['eq', 'user_id', 'u1']])
})

test('merchant-lookup usa la regla guardada sin consultar OpenStreetMap', async () => {
  let fetched = false
  const supabase = createSupabaseDouble({
    categories: { data: [{ name: 'Alimentación' }], error: null },
    merchant_category_rules: { data: [ruleRow], error: null },
  })
  const result = await handleMerchantResourceRequest({
    resource: 'merchant-lookup', method: 'POST', body: { merchant: 'Mercadona' }, supabase, userId: 'u1',
    fetchImpl: async () => { fetched = true; throw new Error('no debería llamarse') },
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.source, 'saved-rule')
  assert.equal(result.body.suggestion.category, 'Alimentación')
  assert.equal(fetched, false)
})

test('una regla guardada con la clave antigua de la web se sigue encontrando', async () => {
  const legacyRow = { ...ruleRow, merchant_name: 'Coca-Cola', merchant_key: 'COCA-COLA' }
  const supabase = createSupabaseDouble({
    categories: { data: [{ name: 'Alimentación' }], error: null },
    merchant_category_rules: { data: [legacyRow], error: null },
  })
  const result = await handleMerchantResourceRequest({
    resource: 'merchant-lookup', method: 'POST', body: { merchant: 'Coca-Cola' }, supabase, userId: 'u1',
    fetchImpl: async () => { throw new Error('no debería llamarse') },
  })
  assert.equal(result.body.source, 'saved-rule')
  const lookup = supabase.calls.find((call) => call.table === 'merchant_category_rules')
  assert.deepEqual(lookup.steps.find((step) => step[0] === 'in'), ['in', 'merchant_key', ['COCACOLA', 'COCA-COLA']])
})

test('el comercio «Google» ya no se queda sin clave', async () => {
  const supabase = createSupabaseDouble({ 'categories.maybeSingle': { data: { id: 'cat-1', name: 'Ocio' }, error: null }, 'merchant_category_rules.single': { data: ruleRow, error: null } })
  const result = await handleMerchantResourceRequest({ resource: 'merchant-rules', method: 'POST', body: { merchantName: 'Google', category: 'Ocio' }, supabase, userId: 'u1' })
  assert.equal(result.status, 200)
})

test('métodos no admitidos devuelven 405 con la cabecera Allow y recursos ajenos devuelven null', async () => {
  const supabase = createSupabaseDouble()
  const result = await handleMerchantResourceRequest({ resource: 'merchant-rules', method: 'PATCH', supabase, userId: 'u1' })
  assert.equal(result.status, 405)
  assert.equal(result.headers.Allow, 'GET, POST, DELETE')
  assert.equal(await handleMerchantResourceRequest({ resource: 'categories', method: 'GET', supabase, userId: 'u1' }), null)
})

test('el adaptador de Vercel responde igual que el módulo compartido', async () => {
  const supabase = createSupabaseDouble({ merchant_category_rules: { data: [ruleRow], error: null } })
  const sent = {}
  const res = {
    setHeader: (name, value) => { sent[name] = value },
    status(code) { sent.status = code; return this },
    json(body) { sent.body = body },
  }
  const handled = await handleMerchantResource({ method: 'GET', query: { resource: 'merchant-rules' }, body: {} }, res, supabase, { id: 'u1' })
  assert.equal(handled, true)
  assert.equal(sent.status, 200)
  assert.equal(sent.body.rules[0].merchantKey, 'MERCADONA')
  assert.equal(await handleMerchantResource({ method: 'GET', query: { resource: 'categories' } }, res, supabase, { id: 'u1' }), false)
})
