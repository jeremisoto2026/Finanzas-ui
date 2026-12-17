import test from 'node:test'
import assert from 'node:assert/strict'
import { spokenNumbersToDigits } from '../src/lib/spoken-numbers.js'
import { parseQuickEntries } from '../src/lib/quick-entries.js'
import { parseQuickEntry } from '../src/lib/quick-entry-parser.js'
import { mergeWithAi, needsAiHelp } from '../src/lib/voice-ai-merge.js'
import {
  amountsInText,
  sanitizeVoiceEntries,
} from '../supabase/functions/voice-entry-ai/sanitize.js'

const ctx = {
  today: '2026-12-16',
  accounts: [
    { id: 'a1', name: 'Revolut' },
    { id: 'a2', name: 'Efectivo', type: 'cash' },
  ],
  categories: ['Alimentación', 'Restaurantes', 'Transporte', 'Vivienda'],
}
const strip = (entries) => entries.map(({ text, ...rest }) => rest)

test('los números dichos con palabras pasan a cifras', () => {
  assert.equal(spokenNumbersToDigits('treinta y cinco'), '35')
  assert.equal(spokenNumbersToDigits('mil doscientos euros'), '1200 euros')
  assert.equal(spokenNumbersToDigits('veintiún euros'), '21 euros')
  assert.equal(spokenNumbersToDigits('un euro'), '1 euro')
  assert.equal(spokenNumbersToDigits('una cerveza'), 'una cerveza')
  assert.equal(spokenNumbersToDigits('quinientos cincuenta'), '550')
})

test('el dictado entiende importes, fechas y forma de pago habladas', () => {
  assert.deepEqual(
    strip(parseQuickEntries('quince euros con cincuenta en Mercadona', ctx)),
    [
      {
        monto: 15.5,
        concepto: 'Mercadona',
        fecha: null,
        cuentaId: null,
        categoria: 'Alimentación',
        metodo: null,
      },
    ],
  )
  const [gasolina] = parseQuickEntries(
    'treinta y cinco de gasolina el tres de diciembre con la tarjeta',
    ctx,
  )
  assert.equal(gasolina.monto, 35)
  assert.equal(gasolina.fecha, '2026-12-03')
  assert.equal(gasolina.metodo, 'Tarjeta')
  assert.equal(gasolina.concepto, 'Gasolina')

  const [cerveza] = parseQuickEntries('una cerveza tres euros con bizum', ctx)
  assert.equal(cerveza.monto, 3)
  assert.equal(cerveza.metodo, 'Bizum')
  assert.equal(cerveza.concepto, 'Cerveza')

  assert.equal(
    parseQuickEntries('alquiler 650 hace dos días', ctx)[0].fecha,
    '2026-12-14',
  )
  assert.equal(parseQuickEntries('pan 2 anoche', ctx)[0].fecha, '2026-12-15')
  assert.equal(parseQuickEntries('dos euros y medio de pan', ctx)[0].monto, 2.5)
  assert.equal(parseQuickEntries('medio euro de chicle', ctx)[0].monto, 0.5)
  assert.equal(parseQuickEntries('3 euros 50 de café', ctx)[0].monto, 3.5)
  assert.equal(parseQuickEntries('20 euros 2 cafés', ctx)[0].monto, 20)
})

test('una fecha con mes futuro se lee como del año pasado', () => {
  assert.equal(
    parseQuickEntries('cena 30 el 20 de diciembre', ctx)[0].fecha,
    '2025-12-20',
  )
})

test('la IA solo se pide cuando el móvil no entiende la frase', () => {
  assert.equal(needsAiHelp([], 'expense'), true)
  assert.equal(
    needsAiHelp(
      [{ monto: 3, concepto: 'Café', categoria: 'Restaurantes' }],
      'expense',
    ),
    false,
  )
  assert.equal(
    needsAiHelp([{ monto: 3, concepto: 'Cosas', categoria: null }], 'expense'),
    true,
  )
  assert.equal(
    needsAiHelp([{ monto: 50, concepto: 'Venta', categoria: null }], 'income'),
    false,
  )
})

test('el importe del móvil manda y la IA solo rellena lo que falta', () => {
  const local = [{ monto: 12, concepto: 'Cosas', categoria: null, fecha: null }]
  const ai = [
    {
      monto: 99,
      concepto: 'Otra cosa',
      categoria: 'Ocio',
      fecha: '2026-12-15',
    },
  ]
  assert.deepEqual(mergeWithAi(local, ai), [
    { monto: 12, concepto: 'Cosas', categoria: 'Ocio', fecha: '2026-12-15' },
  ])
  assert.deepEqual(mergeWithAi([], ai), ai)
  assert.deepEqual(mergeWithAi(local, []), local)
})

test('lo que devuelve la IA se valida antes de usarlo', () => {
  assert.deepEqual(
    [...amountsInText('15,50 € y 1.200 y 3')].sort(),
    [120000, 1550, 300],
  )
  const entries = sanitizeVoiceEntries(
    {
      entries: [
        {
          concept: 'mercadona',
          amount: 15.5,
          date: '2026-12-15',
          category: 'alimentación',
          account_id: 'a1',
          payment_method: 'Tarjeta',
        },
        // Importe inventado: no está en la frase.
        { concept: 'x', amount: 999, date: null, category: null },
        // Fecha futura, categoría y cuenta que no existen.
        {
          concept: 'café',
          amount: 3,
          date: '2027-01-01',
          category: 'Inventada',
          account_id: 'zzz',
          payment_method: 'Cheque',
        },
      ],
    },
    {
      text: '15,50 en mercadona y 3 de café',
      today: '2026-12-16',
      kind: 'expense',
      categories: ['Alimentación', 'Restaurantes'],
      accountIds: ['a1'],
    },
  )
  assert.deepEqual(entries, [
    {
      monto: 15.5,
      concepto: 'Mercadona',
      fecha: '2026-12-15',
      cuentaId: 'a1',
      categoria: 'Alimentación',
      metodo: 'Tarjeta',
    },
    {
      monto: 3,
      concepto: 'Café',
      fecha: null,
      cuentaId: null,
      categoria: null,
      metodo: null,
    },
  ])
  assert.deepEqual(
    sanitizeVoiceEntries('basura', { text: '', today: '2026-12-16' }),
    [],
  )
})

test('el concepto queda corto aunque se dicte una frase larga', () => {
  const options = { today: '2026-12-17', categories: ['Regalos'] }
  const local = parseQuickEntry(
    'le di a mi primo 20 pavos para el regalo de la abuela',
    options,
  )
  assert.equal(local.monto, 20)
  assert.equal(local.concepto, 'Primo regalo abuela')
  assert.equal(needsAiHelp([local]), true)
  const [merged] = mergeWithAi(
    [local],
    [{ monto: 20, concepto: 'Regalo abuela', categoria: 'Regalos' }],
  )
  assert.equal(merged.concepto, 'Regalo abuela')
  assert.equal('conceptoRecortado' in merged, false)
  assert.equal(parseQuickEntry('gasolina 40', options).concepto, 'Gasolina')
})
