import test from 'node:test'
import assert from 'node:assert/strict'
import {
  INTRO_STORAGE_KEY,
  buildIntroPlan,
  introDone,
  joinSpanish,
  readIntroState,
  saveIntroState,
  toggleIntroCategory,
} from '../src/lib/intro-onboarding.js'

function memoryStorage() {
  const data = new Map()
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  }
}

test('une listas en español', () => {
  assert.equal(joinSpanish([]), '')
  assert.equal(joinSpanish(['A']), 'A')
  assert.equal(joinSpanish(['A', 'b']), 'A y b')
  assert.equal(joinSpanish(['A', 'b', 'c']), 'A, b y c')
})

test('se eligen como mucho tres categorías y se pueden quitar', () => {
  let selected = []
  for (const id of ['a', 'b', 'c', 'd'])
    selected = toggleIntroCategory(selected, id)
  assert.deepEqual(selected, ['a', 'b', 'c'])
  assert.deepEqual(toggleIntroCategory(selected, 'b'), ['a', 'c'])
})

test('el plan sigue la forma de apuntar, las categorías y el objetivo', () => {
  const plan = buildIntroPlan({
    goal: 'ahorrar',
    categories: ['comer-fuera', 'suscripciones'],
    method: 'voz',
  })
  assert.equal(plan.length, 3)
  assert.equal(plan[0].title, 'Dicta tus gastos')
  assert.equal(plan[1].title, 'Pon un límite a Comer fuera y suscripciones')
  assert.equal(plan[2].title, 'Aparta dinero para tu objetivo')
})

test('sin respuestas el plan propone los avisos del banco y textos generales', () => {
  const plan = buildIntroPlan()
  assert.equal(plan[0].icon, 'bell')
  assert.equal(plan[1].title, 'Pon límites a lo que más gastas')
  assert.equal(plan[2].title, 'Mira el mes de un vistazo')
})

test('las respuestas se guardan saneadas y marcan la presentación como vista', () => {
  const storage = memoryStorage()
  assert.equal(introDone(storage), false)
  saveIntroState(
    {
      goal: 'inventado',
      method: 'automatico',
      categories: ['casa', 'x', 'ocio', 'pedidos', 'compras'],
    },
    storage,
  )
  assert.equal(introDone(storage), true)
  assert.deepEqual(readIntroState(storage), {
    done: true,
    goal: null,
    method: 'automatico',
    categories: ['casa', 'ocio', 'pedidos'],
  })
})

test('un valor roto en el almacenamiento no rompe la app', () => {
  const storage = memoryStorage()
  storage.setItem(INTRO_STORAGE_KEY, '{roto')
  assert.equal(readIntroState(storage), null)
  assert.equal(introDone(storage), false)
})
