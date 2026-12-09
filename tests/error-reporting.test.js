import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { scrubEvent, scrubText, stripUrl } from '../src/lib/error-reporting.js'

test('scrubText oculta importes, correos, ids y números largos', () => {
  const text =
    'Fallo con 1.234,56 € de ana@example.com cuenta 12345678901 id 3f2b1c9a-1111-2222-3333-444455556666'
  const clean = scrubText(text)
  assert.doesNotMatch(clean, /1\.234,56/)
  assert.doesNotMatch(clean, /ana@example\.com/)
  assert.doesNotMatch(clean, /12345678901/)
  assert.doesNotMatch(clean, /3f2b1c9a/)
  assert.match(clean, /\[importe\]/)
  assert.match(clean, /\[correo\]/)
})

test('stripUrl quita parámetros y fragmentos', () => {
  assert.equal(
    stripUrl('https://app.example.com/gastos?desde=2026-01-01#x'),
    'https://app.example.com/gastos',
  )
  assert.equal(stripUrl('/assets/a.js?v=1'), '/assets/a.js')
})

test('scrubEvent elimina usuario, migas, extra y cabeceras', () => {
  const event = {
    message: 'Pago de 50,00 €',
    user: { id: 'u', email: 'a@b.es', ip_address: '1.2.3.4' },
    breadcrumbs: [{ message: 'click' }],
    extra: { saldo: 1000 },
    server_name: 'host',
    request: {
      url: 'https://app.example.com/x?token=abc',
      headers: { Cookie: 'sb=1' },
      query_string: 'token=abc',
    },
    exception: {
      values: [
        {
          type: 'Error',
          value: 'Saldo 2.000,00 € insuficiente',
          stacktrace: {
            frames: [
              { abs_path: 'https://app.example.com/a.js?x=1', vars: { a: 1 } },
            ],
          },
        },
      ],
    },
  }
  const clean = scrubEvent(event)
  assert.equal(clean.user, undefined)
  assert.equal(clean.breadcrumbs, undefined)
  assert.equal(clean.extra, undefined)
  assert.equal(clean.server_name, undefined)
  assert.deepEqual(clean.request, { url: 'https://app.example.com/x' })
  assert.doesNotMatch(clean.message, /50,00/)
  assert.doesNotMatch(clean.exception.values[0].value, /2\.000,00/)
  assert.equal(
    clean.exception.values[0].stacktrace.frames[0].abs_path,
    'https://app.example.com/a.js',
  )
  assert.equal(clean.exception.values[0].stacktrace.frames[0].vars, undefined)
  assert.ok(event.user, 'no modifica el evento original')
})

test('el aviso de errores solo se activa con DSN y sin datos personales', () => {
  const source = [
    readFileSync(
      new URL('../src/lib/error-reporting.js', import.meta.url),
      'utf8',
    ),
    readFileSync(
      new URL('../src/lib/error-reporting-sdk.js', import.meta.url),
      'utf8',
    ),
  ].join(' ')
  assert.match(source, /if \(!dsn\) return null/)
  assert.match(source, /beforeBreadcrumb: \(\) => null/)
  assert.match(source, /sendDefaultPii: false/)
  assert.match(source, /defaultIntegrations: false/)
  assert.match(source, /tracesSampleRate: 0/)
  assert.match(source, /beforeSend: \(event\) => scrubEvent\(event\)/)
  assert.doesNotMatch(source, /replayIntegration|browserTracingIntegration/)
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
  assert.match(main, /import\.meta\.env\.VITE_SENTRY_DSN/)
})

test('la CSP permite enviar errores solo a Sentry', () => {
  const vercel = JSON.parse(
    readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'),
  )
  const csp = vercel.headers
    .flatMap((entry) => entry.headers)
    .find((header) => header.key === 'Content-Security-Policy').value
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.ingest\.sentry\.io/)
  assert.match(csp, /connect-src [^;]*https:\/\/\*\.ingest\.de\.sentry\.io/)
})

test('sin DSN no se carga Sentry y reportError no hace nada', async () => {
  const { initErrorReporting, reportError } =
    await import('../src/lib/error-reporting.js')
  assert.equal(initErrorReporting({ dsn: '' }), null)
  assert.equal(initErrorReporting(), null)
  assert.doesNotThrow(() => reportError(new Error('x')))
})
