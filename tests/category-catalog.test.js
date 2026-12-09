import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_CATEGORY_CATALOG,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
} from '../src/lib/category-catalog.js'
import {
  normalizeCategoryName,
  uniqueCategoryNames,
} from '../src/lib/category-utils.js'

test('el catálogo universal tiene 18 categorías de gasto y 12 de ingreso sin duplicados', () => {
  assert.equal(DEFAULT_EXPENSE_CATEGORIES.length, 18)
  assert.equal(DEFAULT_INCOME_CATEGORIES.length, 12)
  assert.equal(DEFAULT_CATEGORY_CATALOG.length, 30)
  assert.equal(uniqueCategoryNames(DEFAULT_EXPENSE_CATEGORIES).length, 18)
  assert.equal(uniqueCategoryNames(DEFAULT_INCOME_CATEGORIES).length, 12)
  assert.equal(
    new Set(
      DEFAULT_CATEGORY_CATALOG.map((item) => normalizeCategoryName(item.name)),
    ).size,
    30,
  )
})

test('el catálogo contiene categorías comunes y no incluye etiquetas personales', () => {
  assert.ok(DEFAULT_EXPENSE_CATEGORIES.includes('Alimentación'))
  assert.ok(DEFAULT_EXPENSE_CATEGORIES.includes('Ropa y calzado'))
  assert.ok(DEFAULT_EXPENSE_CATEGORIES.includes('Suministros'))
  assert.ok(DEFAULT_EXPENSE_CATEGORIES.includes('Otros gastos'))
  assert.ok(DEFAULT_INCOME_CATEGORIES.includes('Nómina'))
  assert.ok(DEFAULT_INCOME_CATEGORIES.includes('Cobros de préstamos'))
  assert.ok(DEFAULT_INCOME_CATEGORIES.includes('Otros ingresos'))
  assert.ok(
    !DEFAULT_CATEGORY_CATALOG.some(
      (item) => normalizeCategoryName(item.name) === 'venezuela',
    ),
  )
  assert.ok(!DEFAULT_EXPENSE_CATEGORIES.includes('Familia'))
})

test('todas las categorías universales incluyen dirección, icono y color válidos', () => {
  for (const item of DEFAULT_CATEGORY_CATALOG) {
    assert.ok(['expense', 'income'].includes(item.direction))
    assert.match(item.iconKey, /^[a-z0-9-]{2,40}$/)
    assert.match(item.colorHex, /^#[0-9A-Fa-f]{6}$/)
  }
})

test('la normalización conserva reglas Unicode y elimina duplicados', () => {
  assert.equal(normalizeCategoryName('  ALIMENTACIÓN  '), 'alimentación')
  assert.equal(
    normalizeCategoryName('Alimentación'),
    normalizeCategoryName('Alimentación'),
  )
  assert.notEqual(
    normalizeCategoryName('Educación'),
    normalizeCategoryName('Educacion'),
  )
  assert.deepEqual(
    uniqueCategoryNames([
      'Alimentación',
      ' alimentación ',
      'ALIMENTACIÓN',
      'Hogar',
      'Hogar',
    ]),
    ['Alimentación', 'Hogar'],
  )
})
