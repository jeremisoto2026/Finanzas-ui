import test from 'node:test'
import assert from 'node:assert/strict'
import { handleCors } from '../server/cors.js'

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    ended: false,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    status(code) {
      this.statusCode = code
      return this
    },
    end() {
      this.ended = true
    },
  }
}

test('allows Capacitor Android origin and handles preflight', () => {
  const res = createResponse()
  const handled = handleCors(
    {
      method: 'OPTIONS',
      headers: { origin: 'https://localhost' },
    },
    res,
  )

  assert.equal(handled, true)
  assert.equal(res.statusCode, 204)
  assert.equal(res.ended, true)
  assert.equal(res.headers['access-control-allow-origin'], 'https://localhost')
  assert.match(res.headers['access-control-allow-headers'], /Authorization/i)
})

test('rejects unknown origins without reflecting them', () => {
  const res = createResponse()
  const handled = handleCors(
    {
      method: 'GET',
      headers: { origin: 'https://untrusted.example' },
    },
    res,
  )

  assert.equal(handled, true)
  assert.equal(res.statusCode, 403)
  assert.equal(res.headers['access-control-allow-origin'], undefined)
})

test('allows exact and constrained wildcard origins configured by environment', () => {
  const previous = process.env.CORS_ALLOWED_ORIGINS
  process.env.CORS_ALLOWED_ORIGINS = [
    'https://finanzas-ui-preview.vercel.app',
    'https://finanzas-*-jeremis-projects-53da5f18.vercel.app',
  ].join(',')

  try {
    const exact = createResponse()
    handleCors(
      {
        method: 'GET',
        headers: { origin: 'https://finanzas-ui-preview.vercel.app' },
      },
      exact,
    )
    assert.equal(
      exact.headers['access-control-allow-origin'],
      'https://finanzas-ui-preview.vercel.app',
    )

    const preview = createResponse()
    handleCors(
      {
        method: 'GET',
        headers: {
          origin:
            'https://finanzas-git-feature-jeremis-projects-53da5f18.vercel.app',
        },
      },
      preview,
    )
    assert.equal(
      preview.headers['access-control-allow-origin'],
      'https://finanzas-git-feature-jeremis-projects-53da5f18.vercel.app',
    )

    const otherProject = createResponse()
    const handled = handleCors(
      {
        method: 'GET',
        headers: {
          origin: 'https://finanzas-git-feature-other-project.vercel.app',
        },
      },
      otherProject,
    )
    assert.equal(handled, true)
    assert.equal(otherProject.statusCode, 403)
  } finally {
    if (previous === undefined) delete process.env.CORS_ALLOWED_ORIGINS
    else process.env.CORS_ALLOWED_ORIGINS = previous
  }
})
