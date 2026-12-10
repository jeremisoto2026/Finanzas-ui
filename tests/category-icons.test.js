import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CATEGORY_ICON_COMPONENTS,
  categoryVisual,
} from '../src/lib/category-icons.js'
import {
  DEFAULT_EXPENSE_CATEGORY_DEFINITIONS,
  DEFAULT_INCOME_CATEGORY_DEFINITIONS,
} from '../src/lib/category-catalog.js'

const catalog = [
  ...DEFAULT_EXPENSE_CATEGORY_DEFINITIONS,
  ...DEFAULT_INCOME_CATEGORY_DEFINITIONS,
]

test('cada categoría del catálogo tiene un icono propio y su color', () => {
  for (const item of catalog) {
    assert.ok(
      CATEGORY_ICON_COMPONENTS[item.iconKey],
      `falta el icono «${item.iconKey}» de ${item.name}`,
    )
    const visual = categoryVisual(item.name, item.direction)
    assert.equal(visual.color, item.colorHex, item.name)
    if (item.iconKey !== 'tag') {
      assert.equal(
        visual.Icon,
        CATEGORY_ICON_COMPONENTS[item.iconKey],
        item.name,
      )
    }
  }
})

test('el icono que elige el usuario manda sobre el catálogo', () => {
  const saved = new Map([['ocio', { iconKey: 'plane', colorHex: '#123456' }]])
  const visual = categoryVisual('Ocio', 'expense', saved)
  assert.equal(visual.Icon, CATEGORY_ICON_COMPONENTS.plane)
  assert.equal(visual.color, '#123456')
})

test('las categorías propias reciben un icono por su nombre', () => {
  assert.equal(
    categoryVisual('Préstamos concedidos').Icon,
    CATEGORY_ICON_COMPONENTS['hand-coins'],
  )
  assert.equal(categoryVisual('Gimnasio').Icon, categoryVisual('Deporte').Icon)
  // «Barbería» no debe confundirse con bares/restaurantes.
  assert.notEqual(
    categoryVisual('Barbería').Icon,
    CATEGORY_ICON_COMPONENTS.utensils,
  )
  assert.ok(categoryVisual('Algo raro').Icon)
})
