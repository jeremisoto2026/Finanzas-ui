/**
 * El reconocedor de voz a veces escribe los números con letras («quince euros
 * con cincuenta»). Se pasan a cifras antes de interpretar la frase. «Un» y
 * «una» solo cuentan como 1 delante de «euro», para no convertir «una
 * cerveza» en «1 cerveza».
 */
const UNITS = {
  cero: 0,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiun: 21,
  veintiuno: 21,
  veintiuna: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
}
const TENS = {
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
}
const HUNDREDS = {
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
}

const fold = (word) =>
  word
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

function valueOf(word) {
  const key = fold(word)
  if (key in UNITS) return { kind: 'unit', value: UNITS[key] }
  if (key in TENS) return { kind: 'tens', value: TENS[key] }
  if (key in HUNDREDS) return { kind: 'hundreds', value: HUNDREDS[key] }
  if (key === 'mil') return { kind: 'thousand', value: 1000 }
  return null
}

const EURO_WORD = /^(euros?|€)$/i

/** Convierte las cifras dichas con palabras en dígitos dentro de un texto. */
export function spokenNumbersToDigits(text) {
  const parts = String(text || '').split(/(\s+)/)
  const words = parts.filter((_, index) => index % 2 === 0)
  const out = []
  let i = 0
  while (i < words.length) {
    const word = words[i]
    const lower = fold(word)
    // «un euro», «una libra» no: solo «un/una» + euro.
    if ((lower === 'un' || lower === 'una') && EURO_WORD.test(words[i + 1])) {
      out.push('1')
      i += 1
      continue
    }
    if (!valueOf(word)) {
      out.push(word)
      i += 1
      continue
    }
    let total = 0
    let current = 0
    let j = i
    let last = null
    while (j < words.length) {
      const info = valueOf(words[j])
      if (info) {
        if (info.kind === 'thousand') {
          total += (current || 1) * 1000
          current = 0
        } else if (info.kind === 'hundreds') {
          if (current) break
          current += info.value
        } else if (info.kind === 'tens') {
          if (current % 100 !== 0) break
          current += info.value
        } else {
          if (current % 10 !== 0 || (last === 'unit' && current)) break
          current += info.value
        }
        last = info.kind
        j += 1
        continue
      }
      // «treinta y cinco»: la «y» une decenas y unidades.
      const next = valueOf(words[j + 1] || '')
      if (
        fold(words[j]) === 'y' &&
        last === 'tens' &&
        next?.kind === 'unit' &&
        next.value < 10
      ) {
        j += 1
        continue
      }
      break
    }
    out.push(String(total + current))
    i = j
  }
  // Se reconstruye con espacios simples: el dictado no trae otros.
  return out.join(' ')
}
