import test from 'node:test'
import assert from 'node:assert/strict'
import {
  extractHashtags,
  normalizeTag,
  normalizeTags,
} from '../src/lib/tags.js'
import { validateTags } from '../server/validation.js'

test('normaliza etiquetas igual que la base de datos', () => {
  assert.equal(normalizeTag('#Viaje Madrid'), 'viaje-madrid')
  assert.equal(normalizeTag('  #Navidad!! '), 'navidad')
  assert.equal(normalizeTag('###'), '')
  assert.deepEqual(normalizeTags(['A', 'a', '#b', '']), ['a', 'b'])
  assert.equal(
    normalizeTags(Array.from({ length: 15 }, (_, i) => 't' + i)).length,
    10,
  )
})

test('saca las etiquetas con # de un texto', () => {
  assert.deepEqual(extractHashtags('Cena #viaje-madrid con amigos #Ocio'), {
    text: 'Cena con amigos',
    tags: ['viaje-madrid', 'ocio'],
  })
  assert.deepEqual(extractHashtags('Sin etiquetas'), {
    text: 'Sin etiquetas',
    tags: [],
  })
})

test('el servidor rechaza etiquetas no válidas', () => {
  assert.deepEqual(validateTags(['#Viaje', 'viaje', 'cumple_ana']), [
    'viaje',
    'cumple_ana',
  ])
  assert.deepEqual(validateTags(undefined), [])
  assert.throws(() => validateTags('viaje'), /lista/)
  assert.throws(() => validateTags(['con espacio']), /no es válida/)
  assert.throws(
    () => validateTags(Array.from({ length: 11 }, (_, i) => 't' + i)),
    /más de 10/,
  )
})
