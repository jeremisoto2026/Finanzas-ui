// Presentación de la primera instalación (APK): preguntas, plan y recorrido.
// Las respuestas se quedan en este dispositivo; no se envían a ningún sitio.

export const INTRO_STORAGE_KEY = 'finanzas:intro:v1'
export const MAX_INTRO_CATEGORIES = 3

export const INTRO_GOALS = [
  { id: 'saber', label: 'Saber a dónde va mi dinero' },
  { id: 'gastar-menos', label: 'Gastar menos en lo que no necesito' },
  { id: 'calma', label: 'Dejar de agobiarme con los pagos' },
  { id: 'ahorrar', label: 'Ahorrar para algo concreto' },
]

export const INTRO_CATEGORIES = [
  { id: 'comer-fuera', label: 'Comer fuera' },
  { id: 'supermercado', label: 'Supermercado' },
  { id: 'suscripciones', label: 'Suscripciones' },
  { id: 'ocio', label: 'Ocio y salidas' },
  { id: 'compras', label: 'Ropa y compras' },
  { id: 'transporte', label: 'Transporte' },
  { id: 'casa', label: 'Casa y facturas' },
  { id: 'pedidos', label: 'Pedidos a domicilio' },
]

export const INTRO_METHODS = [
  { id: 'automatico', label: 'Solo, con los avisos del banco' },
  { id: 'voz', label: 'Diciéndolo en voz alta' },
  { id: 'escribir', label: 'Escribiéndolo yo' },
  { id: 'rapido', label: 'Lo que sea más rápido' },
]

const labelOf = (list, id) => list.find((item) => item.id === id)?.label || ''

/** «A», «A y B» o «A, B y C», en minúscula tras la primera palabra. */
export function joinSpanish(items) {
  const clean = items.filter(Boolean)
  if (clean.length <= 1) return clean[0] || ''
  return clean.slice(0, -1).join(', ') + ' y ' + clean.at(-1)
}

/** Selección de categorías con un máximo: añade o quita `id`. */
export function toggleIntroCategory(selected, id) {
  if (selected.includes(id)) return selected.filter((item) => item !== id)
  if (selected.length >= MAX_INTRO_CATEGORIES) return selected
  return [...selected, id]
}

/**
 * Tres pasos concretos según las respuestas. Solo nombra funciones que la app
 * ya tiene; no promete cifras.
 */
export function buildIntroPlan({ goal, categories = [], method } = {}) {
  const steps = []

  if (method === 'voz') {
    steps.push({
      id: 'apuntar',
      icon: 'mic',
      title: 'Dicta tus gastos',
      text: 'Pulsa Añadir y di algo como «15 € café ayer en Revolut». Finanzas rellena el importe, la fecha y la cuenta.',
    })
  } else if (method === 'escribir') {
    steps.push({
      id: 'apuntar',
      icon: 'pen',
      title: 'Apunta en segundos',
      text: 'Escribe una frase como «12,50 comida hoy» y Finanzas la convierte en un gasto con su categoría.',
    })
  } else {
    steps.push({
      id: 'apuntar',
      icon: 'bell',
      title: 'Deja que tus pagos se apunten solos',
      text: 'Activa la detección de avisos de tu banco. Cada pago aparece en Revisar y lo confirmas con un toque.',
    })
  }

  const names = categories
    .map((id) => labelOf(INTRO_CATEGORIES, id))
    .filter(Boolean)
    .map((label, index) => (index === 0 ? label : label.toLowerCase()))
  steps.push({
    id: 'limites',
    icon: 'gauge',
    title: names.length
      ? 'Pon un límite a ' + joinSpanish(names)
      : 'Pon límites a lo que más gastas',
    text: 'Crea un presupuesto mensual por categoría. Verás cuánto te queda y te avisaremos antes de pasarte.',
  })

  const goalStep = {
    saber: {
      icon: 'chart',
      title: 'Mira el mes de un vistazo',
      text: 'En Inicio tienes lo que puedes gastar de verdad y en qué se va el dinero, por categorías.',
    },
    'gastar-menos': {
      icon: 'trend',
      title: 'Revisa qué categorías suben',
      text: 'Compara cada mes con el anterior y detecta los gastos pequeños que se acumulan.',
    },
    calma: {
      icon: 'calendar',
      title: 'Ten tus pagos fijos a la vista',
      text: 'Añade recibos, suscripciones y cuotas. El calendario te recuerda cada cargo antes de que llegue.',
    },
    ahorrar: {
      icon: 'piggy',
      title: 'Aparta dinero para tu objetivo',
      text: 'Crea una reserva: ese dinero deja de contar como disponible y ves cuánto te falta.',
    },
  }[goal] || {
    icon: 'chart',
    title: 'Mira el mes de un vistazo',
    text: 'En Inicio tienes lo que puedes gastar de verdad y en qué se va el dinero.',
  }
  steps.push({ id: 'objetivo', ...goalStep })

  return steps
}

export function readIntroState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(INTRO_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function introDone(storage = globalThis.localStorage) {
  return readIntroState(storage)?.done === true
}

export function saveIntroState(answers, storage = globalThis.localStorage) {
  const goal = labelOf(INTRO_GOALS, answers?.goal) ? answers.goal : null
  const method = labelOf(INTRO_METHODS, answers?.method) ? answers.method : null
  const categories = (
    Array.isArray(answers?.categories) ? answers.categories : []
  )
    .filter((id) => labelOf(INTRO_CATEGORIES, id))
    .slice(0, MAX_INTRO_CATEGORIES)
  try {
    storage?.setItem(
      INTRO_STORAGE_KEY,
      JSON.stringify({ done: true, goal, categories, method }),
    )
  } catch {
    // Sin almacenamiento, la presentación volverá a salir la próxima vez.
  }
}
