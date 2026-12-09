import test from 'node:test'
import assert from 'node:assert/strict'
import expensesHandler from '../api/gastos.js'
import incomesHandler from '../api/ingresos.js'
import {
  createAuthenticatedClient,
  findOwnedAccountId,
  findOrCreateCategory,
  findOrCreateAccount,
} from '../server/supabase.js'

function response() {
  return {
    statusCode: null,
    headers: {},
    payload: null,
    setHeader(name, value) {
      this.headers[name] = value
      return this
    },
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.payload = body
      return this
    },
  }
}

test('la autenticación rechaza una petición sin token antes de crear el cliente', async () => {
  let clientCreated = false
  await assert.rejects(
    createAuthenticatedClient(
      { headers: {} },
      {
        env: {
          SUPABASE_URL: 'https://unit-test.supabase.co',
          SUPABASE_PUBLISHABLE_KEY: 'test-key',
        },
        createClientImpl: () => {
          clientCreated = true
          throw new Error('No debe ejecutarse')
        },
      },
    ),
    (error) => error.statusCode === 401 && /iniciar sesión/.test(error.message),
  )
  assert.equal(clientCreated, false)
})

test('la autenticación valida el token y devuelve únicamente el usuario validado', async () => {
  let received
  const fakeClient = {
    auth: {
      async getUser(token) {
        assert.equal(token, 'valid-test-token')
        return {
          data: { user: { id: 'user-a', email: 'test-a@example.invalid' } },
          error: null,
        }
      },
    },
  }
  const result = await createAuthenticatedClient(
    {
      headers: { authorization: 'Bearer valid-test-token' },
    },
    {
      env: {
        SUPABASE_URL: 'https://unit-test.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      },
      createClientImpl: (...args) => {
        received = args
        return fakeClient
      },
    },
  )
  assert.equal(result.user.id, 'user-a')
  assert.equal(received[0], 'https://unit-test.supabase.co')
  assert.equal(received[1], 'sb_publishable_test')
  assert.equal(
    received[2].global.headers.Authorization,
    'Bearer valid-test-token',
  )
  assert.equal(received[2].auth.persistSession, false)
})

test('un token rechazado por Supabase se traduce a 401 sin filtrar detalles', async () => {
  await assert.rejects(
    createAuthenticatedClient(
      { headers: { authorization: 'Bearer expired-token' } },
      {
        env: {
          SUPABASE_URL: 'https://unit-test.supabase.co',
          SUPABASE_PUBLISHABLE_KEY: 'test-key',
        },
        createClientImpl: () => ({
          auth: {
            async getUser() {
              return {
                data: { user: null },
                error: { message: 'jwt signature invalid' },
              }
            },
          },
        }),
      },
    ),
    (error) =>
      error.statusCode === 401 && !error.message.includes('jwt signature'),
  )
})

test('gastos e ingresos responden 401 a todos los métodos de escritura sin sesión', async () => {
  for (const handler of [expensesHandler, incomesHandler]) {
    for (const method of ['POST', 'PATCH', 'DELETE']) {
      const res = response()
      await handler({ method, headers: {}, query: {}, body: {} }, res)
      assert.equal(res.statusCode, 401, method)
      assert.match(res.payload.error, /iniciar sesión/)
    }
  }
})

test('la lectura de gastos e ingresos también requiere una sesión válida', async () => {
  for (const handler of [expensesHandler, incomesHandler]) {
    const res = response()
    await handler({ method: 'GET', headers: {}, query: {}, body: {} }, res)
    assert.equal(res.statusCode, 401)
  }
})

function accountLookup({ ownerId, requestedId, accountId }) {
  const filters = []
  const query = {
    select() {
      return this
    },
    eq(column, value) {
      filters.push([column, value])
      return this
    },
    async maybeSingle() {
      const owner = filters.find(([column]) => column === 'user_id')?.[1]
      const id = filters.find(([column]) => column === 'id')?.[1]
      return {
        data:
          owner === ownerId && id === requestedId ? { id: accountId } : null,
        error: null,
      }
    },
  }
  return {
    from(table) {
      assert.equal(table, 'accounts')
      return query
    },
    filters,
  }
}

test('una cuenta de otro usuario no supera la comprobación de propiedad', async () => {
  const supabase = accountLookup({
    ownerId: 'user-b',
    requestedId: 'account-7',
    accountId: 'account-7',
  })
  await assert.rejects(
    findOwnedAccountId(supabase, 'user-a', 'account-7'),
    (error) => error.statusCode === 400 && /no pertenece/.test(error.message),
  )
  assert.deepEqual(supabase.filters, [
    ['user_id', 'user-a'],
    ['id', 'account-7'],
  ])
})

test('una cuenta del usuario correcto devuelve su id y no acepta identificadores vacíos', async () => {
  const supabase = accountLookup({
    ownerId: 'user-a',
    requestedId: 'account-7',
    accountId: 'account-7',
  })
  assert.equal(
    await findOwnedAccountId(supabase, 'user-a', 'account-7'),
    'account-7',
  )
  await assert.rejects(
    findOwnedAccountId(supabase, 'user-a', '  '),
    (error) => error.statusCode === 400,
  )
})

test('las categorías y cuentas se resuelven mediante RPC y propagan errores', async () => {
  const calls = []
  const supabase = {
    async rpc(name, args) {
      calls.push([name, args])
      if (name === 'get_or_create_category')
        return { data: 'category-1', error: null }
      if (name === 'get_or_create_account')
        return { data: 'account-1', error: null }
      return { data: null, error: { code: 'XX000' } }
    },
  }
  assert.equal(
    await findOrCreateCategory(
      supabase,
      'user-a',
      '  Ropa   y calzado ',
      'expense',
    ),
    'category-1',
  )
  assert.equal(
    await findOrCreateCategory(supabase, 'user-a', '   ', 'expense'),
    null,
  )
  assert.equal(
    await findOrCreateAccount(supabase, 'user-a', '  BBVA  '),
    'account-1',
  )
  assert.equal(calls[0][1].p_name, 'Ropa y calzado')
  assert.equal(calls[0][1].p_direction, 'expense')
  assert.equal(calls[1][1].p_name, 'BBVA')
  assert.ok(calls[1][1].p_opening_balance_date)
  await assert.rejects(
    findOrCreateCategory(
      { rpc: async () => ({ data: null, error: { code: 'XX000' } }) },
      'user-a',
      'Ocio',
    ),
  )
})
