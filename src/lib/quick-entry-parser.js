import { isCashAccount } from './account-types.js'
import { classifyKnownMerchant } from './merchant-classifier.js'
import { dateFromDayNumber, dayNumber, foldText } from './text-normalize.js'

/** Palabras habituales → categoría por defecto de la app. */
const CATEGORY_KEYWORDS = [
  [
    'Restaurantes',
    'cafe cafes cafeteria bar bares restaurante cena cenar almuerzo desayuno menu pizza hamburguesa burger kebab sushi cerveza cervezas copas copa tapas comida_fuera',
  ],
  [
    'Alimentación',
    'super supermercado mercadona lidl carrefour aldi eroski alcampo compra fruta fruteria panaderia pan carniceria',
  ],
  [
    'Transporte',
    'gasolina diesel taxi uber cabify bolt metro bus autobus tren renfe parking aparcamiento peaje bicicleta patinete',
  ],
  [
    'Ocio',
    'cine concierto entradas entrada teatro museo fiesta videojuego juego bolera',
  ],
  ['Salud', 'farmacia medico dentista fisio fisioterapia hospital optica'],
  [
    'Ropa y calzado',
    'ropa zapatos zapatillas camiseta pantalon chaqueta abrigo',
  ],
  ['Suscripciones', 'netflix spotify hbo disney suscripcion youtube'],
  ['Cuidado personal', 'peluqueria barberia corte manicura'],
  ['Mascotas', 'veterinario pienso perro gato mascota'],
  ['Viajes', 'hotel vuelo avion airbnb hostal booking'],
  ['Vivienda', 'alquiler hipoteca comunidad'],
  ['Suministros', 'luz agua gas electricidad butano'],
  ['Telefonía e Internet', 'movil fibra internet telefono'],
  ['Educación', 'libro libros curso academia matricula'],
  ['Regalos', 'regalo regalos'],
].map(([category, words]) => [category, new Set(words.split(' '))])

/** Palabras habituales → categoría de ingreso por defecto de la app. */
const INCOME_CATEGORY_KEYWORDS = [
  ['Nómina', 'nomina sueldo salario paga extra'],
  ['Trabajo autónomo', 'factura facturas cliente clientes autonomo honorarios'],
  ['Trabajos puntuales', 'chapuza chapuzas encargo trabajillo extra_puntual'],
  ['Propinas', 'propina propinas'],
  ['Prestaciones y ayudas', 'paro prestacion ayuda subsidio pension beca sepe'],
  ['Alquileres recibidos', 'alquiler inquilino inquilinos renta'],
  ['Ventas', 'venta vendi vendido wallapop vinted milanuncios'],
  ['Cobros de préstamos', 'presto prestamo devolvio'],
  [
    'Reembolsos y devoluciones',
    'reembolso devolucion devuelto devolvieron abono hacienda bizum',
  ],
  ['Regalos recibidos', 'regalo regalaron cumpleanos'],
  ['Intereses y dividendos', 'intereses interes dividendo dividendos'],
].map(([category, words]) => [category, new Set(words.split(' '))])

const MONTHS = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
}

/** «con bizum», «en efectivo»… → método de pago del formulario de gasto. */
const PAYMENT_METHODS = [
  [/\b(?:con |por |via )?bizum\b/, 'Bizum'],
  [/\b(?:con |en |por )?(?:efectivo|metalico|cash)\b/, 'Efectivo'],
  [/\b(?:con |por )?(?:la )?tarjeta\b/, 'Tarjeta'],
  [/\b(?:por |con )?(?:una )?transferencia\b/, 'Transferencia'],
]

const WEEKDAYS = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
}

const STOPWORDS = new Set([
  'a',
  'al',
  'de',
  'del',
  'en',
  'con',
  'por',
  'para',
  'el',
  'la',
  'los',
  'las',
  'un',
  'una',
  'y',
  'desde',
  'pague',
  'pagado',
  'gaste',
  'gastado',
  'euros',
  'euro',
  'eur',
])

// Palabras que sobran en cualquier parte del concepto: quién pagó, verbos de
// gasto y formas coloquiales de decir euros. «Le di a mi primo 20 pavos para el
// regalo» queda en «Primo regalo» y, si la IA está activa, ella lo afina.
const FILLER = new Set([
  'mi',
  'mis',
  'me',
  'le',
  'les',
  'te',
  'se',
  'su',
  'sus',
  'he',
  'ha',
  'di',
  'dado',
  'dio',
  'compre',
  'comprado',
  'pague',
  'gaste',
  'pavos',
  'pavo',
  'pelas',
  'unos',
  'unas',
  'algo',
])

/** Concepto demasiado largo para ser un título: mejor que lo resuma la IA. */
export function isLongConcept(concepto) {
  const text = String(concepto || '').trim()
  return text.length > 32 || text.split(/s+/).length > 4
}

export function parseAmountText(raw) {
  let value = String(raw || '').trim()
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(value))
    value = value.replace(/\./g, '').replace(',', '.')
  else value = value.replace(',', '.')
  const amount = Number(value)
  return Number.isFinite(amount) && amount > 0 ? amount : null
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function validDate(year, month, day) {
  const value = `${year}-${pad(month)}-${pad(day)}`
  return dayNumber(value) === null ? null : value
}

function findDate(text, today) {
  const todayDay = dayNumber(today)
  const [year, month] = today.split('-').map(Number)
  const rules = [
    [
      /\bantes de ayer\b|\banteayer\b|\bantier\b/,
      () => dateFromDayNumber(todayDay - 2),
    ],
    [/\bayer\b|\banoche\b/, () => dateFromDayNumber(todayDay - 1)],
    [/\bhoy\b|\besta (?:manana|tarde|noche)\b/, () => today],
    [
      /\bhace (\d{1,2}|un|una) (dias?|semanas?)\b/,
      (match) => {
        const count = /^\d/.test(match[1]) ? Number(match[1]) : 1
        const days = match[2].startsWith('semana') ? count * 7 : count
        return days <= 366 ? dateFromDayNumber(todayDay - days) : null
      },
    ],
    [/\bla semana pasada\b/, () => dateFromDayNumber(todayDay - 7)],
    [
      /\b(?:el )?(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?: de (\d{4}))?\b/,
      (match) => {
        const day = Number(match[1])
        const monthNumber = MONTHS[match[2]]
        if (match[3]) return validDate(Number(match[3]), monthNumber, day)
        const date = validDate(year, monthNumber, day)
        // Sin año: si cae en el futuro, es del año pasado.
        return date && date > today
          ? validDate(year - 1, monthNumber, day)
          : date
      },
    ],
    [
      /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?\b/,
      (match) => {
        let y = match[3] ? Number(match[3]) : year
        if (y < 100) y += 2000
        const date = validDate(y, Number(match[2]), Number(match[1]))
        if (!date || match[3]) return date
        // Sin año: si cae en el futuro, es del año pasado.
        return date > today
          ? validDate(year - 1, Number(match[2]), Number(match[1]))
          : date
      },
    ],
    [
      /\b(?:el )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)( pasado)?\b/,
      (match) => {
        const weekday = new Date(`${today}T12:00:00Z`).getUTCDay()
        const back = (weekday - WEEKDAYS[match[1]] + 7) % 7
        return dateFromDayNumber(todayDay - back)
      },
    ],
    [
      /\b(?:el )?dia (\d{1,2})\b/,
      (match) => {
        const date = validDate(year, month, Number(match[1]))
        if (date && date <= today) return date
        const previous = month === 1 ? [year - 1, 12] : [year, month - 1]
        return validDate(previous[0], previous[1], Number(match[1]))
      },
    ],
  ]
  for (const [pattern, resolve] of rules) {
    const match = pattern.exec(text)
    if (!match) continue
    const date = resolve(match)
    if (date) return { date, phrase: match[0] }
  }
  return null
}

function findAccount(text, accounts) {
  const words = ` ${text} `
  const active = accounts.filter((account) => account?.isActive !== false)
  let best = null
  for (const account of active) {
    for (const label of [account.name, account.institution]) {
      const folded = foldText(label)
      if (folded.length < 3 || !words.includes(` ${folded} `)) continue
      if (!best || folded.length > best.phrase.length)
        best = { account, phrase: folded }
    }
  }
  if (best) return best
  const cashWord = /\b(efectivo|metalico|cash)\b/.exec(text)
  if (cashWord) {
    const cash = active.find(isCashAccount)
    if (cash) return { account: cash, phrase: cashWord[0] }
  }
  return null
}

function pickCategory(text, concepto, categories, kind = 'expense') {
  const available = new Map(
    categories.map((category) => [foldText(category), category]),
  )
  const income = kind === 'income'
  if (!income) {
    const known = classifyKnownMerchant(concepto, categories)
    if (known?.category) return known.category
  }
  const words = text.split(' ')
  for (const [category, keywords] of income
    ? INCOME_CATEGORY_KEYWORDS
    : CATEGORY_KEYWORDS) {
    if (!words.some((word) => keywords.has(word))) continue
    const match = available.get(foldText(category))
    if (match) return match
  }
  return null
}

function tokenize(input) {
  return String(input)
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ raw, fold: foldText(raw), removed: false }))
}

/** Marca como usadas las palabras consecutivas que forman `phrase`. */
function removeSequence(tokens, phrase) {
  const target = foldText(phrase)
  if (!target) return
  for (let start = 0; start < tokens.length; start += 1) {
    let joined = ''
    for (let end = start; end < tokens.length; end += 1) {
      if (tokens[end].removed) break
      if (!tokens[end].fold) continue
      joined = joined ? `${joined} ${tokens[end].fold}` : tokens[end].fold
      if (joined === target) {
        for (let i = start; i <= end; i += 1) tokens[i].removed = true
        return
      }
      if (!target.startsWith(joined)) break
    }
  }
}

const CURRENCY_WORD = /^(€|eur|euro|euros)[.,;:]?$/i
const AMOUNT_TOKEN =
  /^(€?)(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(€|eur|euros?)?[.,;:]?$/i

function takeAmount(tokens) {
  const candidates = tokens
    .map((token, index) => ({
      token,
      index,
      match: AMOUNT_TOKEN.exec(token.raw),
    }))
    .filter(({ token, match }) => !token.removed && match)
  if (!candidates.length) return null
  const withCurrency = candidates.find(
    ({ index, match }) =>
      match[1] || match[3] || CURRENCY_WORD.test(tokens[index + 1]?.raw || ''),
  )
  const chosen = withCurrency || candidates[0]
  const amount = parseAmountText(chosen.match[2])
  if (amount === null) return null
  chosen.token.removed = true
  const next = tokens[chosen.index + 1]
  if (next && CURRENCY_WORD.test(next.raw)) next.removed = true
  return amount
}

/**
 * Interpreta una frase como «15 € café ayer en Revolut» y devuelve los campos
 * del formulario de gasto o de ingreso (`kind`). Todo se hace en el dispositivo: el texto no sale
 * del móvil. El usuario revisa el formulario antes de guardar.
 */
export function parseQuickEntry(
  input,
  { today, accounts = [], categories = [], kind = 'expense' } = {},
) {
  const original = String(input || '').trim()
  const result = {
    monto: null,
    concepto: '',
    fecha: null,
    cuentaId: null,
    categoria: null,
    metodo: null,
  }
  if (!original || dayNumber(today) === null) return result
  const tokens = tokenize(original)
  const plain = original
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  // Fecha primero, para que «12/03» no se lea como importe.
  const date = findDate(plain, today)
  if (date) {
    result.fecha = date.date
    removeSequence(tokens, date.phrase)
  }

  result.monto = takeAmount(tokens)

  if (kind === 'expense') {
    for (const [pattern, method] of PAYMENT_METHODS) {
      const match = pattern.exec(plain)
      if (!match) continue
      result.metodo = method
      // «con bizum» no forma parte del concepto, salvo «efectivo» si también
      // es el nombre de una cuenta (lo quita la cuenta).
      removeSequence(tokens, match[0])
      break
    }
  }

  const account = findAccount(foldText(original), accounts)
  if (account) {
    result.cuentaId = account.account.id
    removeSequence(tokens, account.phrase)
  }

  const words = tokens
    .filter((token) => !token.removed && token.fold)
    .map((token) => ({
      ...token,
      raw: token.raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''),
    }))
    .filter((token) => token.raw && !FILLER.has(token.fold))
  while (words.length && STOPWORDS.has(words[0].fold)) words.shift()
  while (words.length && STOPWORDS.has(words[words.length - 1].fold))
    words.pop()
  let concepto = words.map((token) => token.raw).join(' ')
  // Frase larga: sin «de», «para», «la»… y como mucho cuatro palabras.
  if (isLongConcept(concepto)) {
    concepto = words
      .filter((token) => !STOPWORDS.has(token.fold))
      .slice(0, 4)
      .map((token) => token.raw)
      .join(' ')
    // Recortado a ciegas: si la IA está activa, ella lo resume mejor.
    result.conceptoRecortado = true
  }
  result.concepto = concepto
    ? concepto.charAt(0).toLocaleUpperCase('es') + concepto.slice(1)
    : ''
  result.categoria = pickCategory(
    foldText(original),
    result.concepto,
    categories,
    kind,
  )
  return result
}

/** Categoría de gasto probable para un concepto (p. ej. de un extracto). */
export function guessExpenseCategory(concepto, categories = []) {
  return pickCategory(foldText(concepto), concepto, categories)
}
