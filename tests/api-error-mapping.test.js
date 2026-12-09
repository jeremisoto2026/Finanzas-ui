import test from 'node:test'
import assert from 'node:assert/strict'
import { sendApiError } from '../server/supabase.js'

function response() {
  return {
    statusCode: null,
    payload: null,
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

test('sendApiError maps database validation and overflow errors to 400', () => {
  for (const code of ['23514', '22003', '22P02', '23502']) {
    const res = response()
    sendApiError(
      res,
      { code, message: 'internal database detail' },
      'Error general',
    )
    assert.equal(res.statusCode, 400)
    assert.equal(
      res.payload.error,
      'Los datos enviados no cumplen los requisitos.',
    )
  }
})

test('sendApiError maps unique and foreign-key conflicts safely', () => {
  const unique = response()
  sendApiError(unique, { code: '23505', message: 'duplicate key value' })
  assert.equal(unique.statusCode, 409)
  assert.match(unique.payload.error, /Ya existe un registro/)

  const foreignKey = response()
  sendApiError(foreignKey, { code: '23503', message: 'constraint detail' })
  assert.equal(foreignKey.statusCode, 409)
  assert.match(foreignKey.payload.error, /relacionado/)
})

test('sendApiError preserves explicit validation and auth statuses', () => {
  const validation = response()
  sendApiError(validation, {
    statusCode: 400,
    message: 'El concepto es obligatorio.',
  })
  assert.equal(validation.statusCode, 400)
  assert.equal(validation.payload.error, 'El concepto es obligatorio.')

  const auth = response()
  sendApiError(auth, { statusCode: 401, message: 'Debes iniciar sesión.' })
  assert.equal(auth.statusCode, 401)
  assert.equal(auth.payload.error, 'Debes iniciar sesión.')
})

test('sendApiError hides unexpected database errors behind the Spanish fallback', () => {
  const res = response()
  sendApiError(
    res,
    { code: 'XX000', message: 'secret database internals' },
    'No se pudieron guardar los datos.',
  )
  assert.equal(res.statusCode, 500)
  assert.equal(res.payload.error, 'No se pudieron guardar los datos.')
})
