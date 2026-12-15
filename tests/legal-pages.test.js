import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) =>
  readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('las páginas públicas de privacidad y de borrado existen y se enlazan', () => {
  const privacy = read('public/privacidad.html')
  const deletion = read('public/borrar-cuenta.html')
  const vercel = JSON.parse(read('vercel.json'))

  assert.match(privacy, /<html lang="es">/)
  assert.match(privacy, /Jeremi Soto/)
  assert.match(privacy, /30 días/)
  assert.match(privacy, /16 años/)
  assert.match(privacy, /href="\/borrar-cuenta"/)
  assert.match(deletion, /Más → Ajustes → Tus datos/)
  assert.match(deletion, /href="\/privacidad"/)
  // Sin scripts: la CSP solo permite los propios y estas páginas no los necesitan.
  assert.doesNotMatch(privacy + deletion, /<script/i)

  const destinations = Object.fromEntries(
    vercel.rewrites.map((rule) => [rule.source, rule.destination]),
  )
  assert.equal(destinations['/privacidad'], '/privacidad.html')
  assert.equal(destinations['/borrar-cuenta'], '/borrar-cuenta.html')
  const catchAll = vercel.rewrites.findIndex((rule) => rule.source === '/(.*)')
  const privacyRule = vercel.rewrites.findIndex(
    (rule) => rule.source === '/privacidad',
  )
  assert.ok(privacyRule < catchAll, 'las rutas legales van antes del comodín')

  assert.match(
    read('src/components/AccountDataPrivacySettings.jsx'),
    /href="\/privacidad\.html"/,
  )
})

test('el correo de contacto es el mismo en las dos páginas', () => {
  const emails = [
    'public/privacidad.html',
    'public/borrar-cuenta.html',
  ].flatMap((path) =>
    [...read(path).matchAll(/href="mailto:([^"]+)" data-contact-email/g)].map(
      (match) => match[1],
    ),
  )
  assert.ok(emails.length >= 3)
  assert.deepEqual([...new Set(emails)], ['finanzasapp.ayuda@gmail.com'])
})
