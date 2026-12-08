// Lectura de extractos bancarios en PDF (texto ya extraído del PDF).
// Funciona sin red: el PDF se lee en el dispositivo y nada se envía a un servidor.
// Cada banco maqueta el PDF a su manera, así que el resultado siempre se revisa
// antes de importar: las filas con tipo dudoso se marcan para comprobarlas.

import { fromCents } from './finance-core.js'
import { foldText } from './text-normalize.js'

export const PDF_MAX_ROWS = 2000

const MONTHS = {
  ene: 1,
  enero: 1,
  jan: 1,
  january: 1,
  feb: 2,
  febrero: 2,
  february: 2,
  mar: 3,
  marzo: 3,
  march: 3,
  abr: 4,
  abril: 4,
  apr: 4,
  april: 4,
  may: 5,
  mayo: 5,
  jun: 6,
  junio: 6,
  june: 6,
  jul: 7,
  julio: 7,
  july: 7,
  ago: 8,
  agosto: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  septiembre: 9,
  september: 9,
  set: 9,
  oct: 10,
  octubre: 10,
  october: 10,
  nov: 11,
  noviembre: 11,
  november: 11,
  dic: 12,
  diciembre: 12,
  dec: 12,
  december: 12,
}

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})\b/
// «02/11» sin año (BBVA y otros): el año sale de la cabecera del extracto.
const SHORT_DATE = /^(\d{1,2})\/(\d{1,2})(?=\s)/
// Número de tarjeta al principio de la línea de detalle (completo o enmascarado).
const CARD_NUMBER = /^(?:(?:\d{4}|[*x]{4})[\s-]*){3}\d{4}\b\s*|^\d{13,19}\b\s*/i
const TEXT_DATE =
  /^(\d{1,2})\s+(?:de\s+)?([a-záéíóú]{3,10})\.?(?:\s+(?:de\s+)?(\d{4}))?\b/i
const ENGLISH_DATE = /^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/i
// Importes: 1.234,56 · -12,95 · 12,95 € · €12.95 · 1,234.56 · 12,95-
const AMOUNT =
  /(?<![\w,.])([+-]|−)?\s?(?:€\s?)?(\d{1,3}(?:[.,]\d{3})+|\d+)([.,]\d{2})(?!\d)\s?(?:€|EUR)?(-)?/g

const SKIP_LINE =
  /^(saldo (anterior|inicial|final|a fecha|al)|total(es)?\b|suma\b|resumen|fecha\s+(valor|operaci)|date\s+description|p[aá]gina \d|page \d|iban\b|bic\b|titular|extracto|n[uú]mero de cuenta)/
const INCOME_HINT =
  /\b(abono|ingreso|nomina|transferencia recibida|recibid[oa]|reembolso|devolucion|bizum recibido|top-?up|recarga|money added|refund|received|salary|interes(es)? a tu favor)\b/
const EXPENSE_HINT =
  /\b(compra|pago|cargo|recibo|adeudo|comision|retirada|cajero|transferencia emitida|enviad[oa]|bizum enviado|card payment|payment|withdrawal|fee|sent)\b/

function validDate(year, month, day) {
  if (year < 100) year += 2000
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    year < 1990 ||
    year > 2100
  )
    return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Lee una fecha al principio del texto. Devuelve { fecha, rest } o null. */
export function readLeadingDate(text, fallbackYear) {
  const value = String(text || '').trim()
  let match = ISO_DATE.exec(value)
  if (match) {
    const fecha = validDate(+match[1], +match[2], +match[3])
    return fecha ? { fecha, rest: value.slice(match[0].length).trim() } : null
  }
  match = NUMERIC_DATE.exec(value)
  if (match) {
    const fecha = validDate(+match[3], +match[2], +match[1])
    return fecha ? { fecha, rest: value.slice(match[0].length).trim() } : null
  }
  match = SHORT_DATE.exec(value)
  if (match && fallbackYear) {
    const fecha = validDate(fallbackYear, +match[2], +match[1])
    return fecha ? { fecha, rest: value.slice(match[0].length).trim() } : null
  }
  match = TEXT_DATE.exec(value)
  if (match) {
    const month = MONTHS[foldText(match[2]).toLowerCase()]
    const year = match[3] ? +match[3] : fallbackYear
    const fecha = month && year ? validDate(year, month, +match[1]) : null
    return fecha ? { fecha, rest: value.slice(match[0].length).trim() } : null
  }
  match = ENGLISH_DATE.exec(value)
  if (match) {
    const month = MONTHS[match[1].toLowerCase()]
    const fecha = month ? validDate(+match[3], month, +match[2]) : null
    return fecha ? { fecha, rest: value.slice(match[0].length).trim() } : null
  }
  return null
}

function amountToCents(integer, decimals) {
  const whole = integer.replace(/[.\s,]/g, '')
  return Number(whole) * 100 + Number(decimals.slice(1))
}

/** Encuentra los importes de una línea, de izquierda a derecha. */
export function findAmounts(text) {
  const found = []
  for (const match of String(text || '').matchAll(AMOUNT)) {
    const cents = amountToCents(match[2], match[3])
    if (!Number.isFinite(cents)) continue
    const negative = Boolean(match[1] && match[1] !== '+') || Boolean(match[4])
    found.push({
      cents,
      signed: Boolean(match[1] || match[4]),
      negative,
      index: match.index,
    })
  }
  return found
}

/**
 * Agrupa los fragmentos de texto de pdf.js en líneas (misma página y altura),
 * ordenadas de arriba abajo y de izquierda a derecha.
 */
export function groupTextItemsIntoLines(pages) {
  const lines = []
  pages.forEach((items, pageIndex) => {
    const rows = []
    for (const item of items) {
      const text = String(item.str || '').trim()
      if (!text) continue
      const y = item.transform ? item.transform[5] : item.y
      const x = item.transform ? item.transform[4] : item.x
      const height = Math.max(4, Math.abs(item.height || 8))
      let row = rows.find(
        (candidate) => Math.abs(candidate.y - y) <= height * 0.45,
      )
      if (!row) {
        row = { y, parts: [] }
        rows.push(row)
      }
      row.parts.push({ x, text })
    }
    rows
      .sort((a, b) => b.y - a.y)
      .forEach((row) => {
        const text = row.parts
          .sort((a, b) => a.x - b.x)
          .map((part) => part.text)
          .join('  ')
        lines.push({ page: pageIndex + 1, text })
      })
  })
  return lines
}

function guessYear(lines) {
  const head = lines.slice(0, 80)
  // Primero el periodo («Extracto de noviembre 2026») o una fecha completa;
  // así no se confunde con números de cuenta que contengan «20xx».
  for (const line of head) {
    const folded = foldText(line.text).toLowerCase()
    for (const period of folded.matchAll(
      /\b([a-z]{3,10})\.?\s+(?:de\s+)?(20\d{2})\b/g,
    )) {
      if (MONTHS[period[1]]) return Number(period[2])
    }
    const full = /\b\d{1,2}[/.-]\d{1,2}[/.-](20\d{2})\b/.exec(line.text)
    if (full) return Number(full[1])
  }
  for (const line of head) {
    const match = /\b(20\d{2})\b/.exec(line.text)
    if (match) return Number(match[1])
  }
  return new Date().getFullYear()
}

/** Línea de detalle bajo el movimiento: quita el número de tarjeta y el país. */
function detailText(text) {
  const card = CARD_NUMBER.test(text)
  const clean = text
    .replace(CARD_NUMBER, '')
    .replace(/\s{2,}[A-Z]{2}$/, '')
    .trim()
  return { card, clean }
}

function cleanConcept(text) {
  return text
    .replace(/\s{2,}/g, ' ')
    .replace(/^[-–·|\s]+|[-–·|\s]+$/g, '')
    .slice(0, 180)
}

/**
 * Convierte las líneas de texto de un extracto en movimientos.
 * Devuelve el mismo formato que la lectura de CSV.
 */
export function readPdfStatementLines(lines) {
  const year = guessYear(lines)
  const candidates = []
  let skipped = 0

  lines.forEach((line, index) => {
    const folded = foldText(line.text).toLowerCase()
    const first = readLeadingDate(line.text, year)
    if (!first) {
      // Una línea sin fecha ni importes justo debajo completa el concepto.
      const last = candidates[candidates.length - 1]
      if (
        last &&
        last.index === index - 1 &&
        !last.extended &&
        !findAmounts(line.text).length &&
        !SKIP_LINE.test(folded) &&
        line.text.length <= 80
      ) {
        const detail = detailText(line.text)
        // Pago con tarjeta: el comercio es más útil que «Pago con tarjeta en…».
        // Si solo queda un código de cajero («01826517 999»), se deja el original.
        const hasWords = /\p{L}{2}/u.test(detail.clean)
        last.concepto = cleanConcept(
          detail.card
            ? hasWords
              ? detail.clean
              : last.concepto
            : `${last.concepto} ${detail.clean}`,
        )
        last.extended = true
      }
      return
    }
    // Fecha de operación y, a veces, fecha valor.
    const second = readLeadingDate(first.rest, year)
    const body = second ? second.rest : first.rest
    const amounts = findAmounts(body)
    if (!amounts.length || SKIP_LINE.test(folded.replace(/^[\d/.\-\s]+/, ''))) {
      if (amounts.length) skipped += 1
      return
    }
    const movement =
      amounts.length >= 2 ? amounts[amounts.length - 2] : amounts[0]
    const balance = amounts.length >= 2 ? amounts[amounts.length - 1] : null
    const concepto = cleanConcept(body.slice(0, amounts[0].index))
    if (!concepto || movement.cents === 0) {
      skipped += 1
      return
    }
    candidates.push({
      index,
      fecha: first.fecha,
      concepto,
      cents: movement.cents,
      signed: movement.signed,
      negative: movement.negative,
      balance: balance
        ? balance.negative
          ? -balance.cents
          : balance.cents
        : null,
    })
  })

  const near = (a, b) => Math.abs(a - b) <= 1
  candidates.forEach((row, position) => {
    if (row.signed) {
      row.tipo = row.negative ? 'gasto' : 'ingreso'
      return
    }
    // Sin signo: se deduce con el saldo de la línea anterior o la siguiente.
    const previous = candidates[position - 1]?.balance
    const next = candidates[position + 1]?.balance
    if (row.balance !== null && previous != null) {
      if (near(previous + row.cents, row.balance)) row.tipo = 'ingreso'
      else if (near(previous - row.cents, row.balance)) row.tipo = 'gasto'
    }
    if (!row.tipo && row.balance !== null && next != null) {
      if (near(next + row.cents, row.balance)) row.tipo = 'ingreso'
      else if (near(next - row.cents, row.balance)) row.tipo = 'gasto'
    }
    if (!row.tipo) {
      const concept = foldText(row.concepto).toLowerCase()
      row.tipo =
        INCOME_HINT.test(concept) && !EXPENSE_HINT.test(concept)
          ? 'ingreso'
          : 'gasto'
      row.tipoDudoso = true
    }
  })

  if (!candidates.length) {
    return {
      ok: false,
      error:
        'No encontramos movimientos en este PDF. Si es una imagen escaneada, descarga el extracto digital desde la web o la app de tu banco, o usa el formato CSV.',
      rows: [],
    }
  }
  if (candidates.length > PDF_MAX_ROWS) {
    return {
      ok: false,
      error: `El PDF tiene ${candidates.length} movimientos. Importa como máximo ${PDF_MAX_ROWS} de una vez (por ejemplo, un extracto por meses).`,
      rows: [],
    }
  }

  const seen = new Map()
  const rows = candidates.map((row) => {
    const base = [row.fecha, row.cents, row.tipo, foldText(row.concepto)].join(
      '|',
    )
    const occurrence = (seen.get(base) || 0) + 1
    seen.set(base, occurrence)
    return {
      line: row.index + 1,
      fecha: row.fecha,
      concepto: row.concepto,
      monto: fromCents(row.cents),
      tipo: row.tipo,
      tipoDudoso: Boolean(row.tipoDudoso),
      moneda: '',
      fingerprint: `pdf|${base}|${occurrence}`,
    }
  })
  return {
    ok: true,
    error: '',
    rows,
    skipped,
    dudosos: rows.filter((row) => row.tipoDudoso).length,
    format: 'pdf',
  }
}
