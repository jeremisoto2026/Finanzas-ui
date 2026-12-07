import { fromCents, toCents } from './finance-core.js'
import { dayNumber, foldText } from './text-normalize.js'

export const CSV_MAX_ROWS = 1000

/** Detecta el separador mirando las primeras líneas (fuera de comillas). */
export function detectDelimiter(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(0, 15)
  let best = ','
  let bestScore = -1
  for (const delimiter of [';', ',', '\t', '|']) {
    const counts = lines.map((line) => {
      let count = 0
      let quoted = false
      for (const char of line) {
        if (char === '"') quoted = !quoted
        else if (char === delimiter && !quoted) count += 1
      }
      return count
    })
    const max = Math.max(0, ...counts)
    const consistent = counts.filter((count) => count === max).length
    const score = max > 0 ? consistent * 100 + max : -1
    if (score > bestScore) {
      bestScore = score
      best = delimiter
    }
  }
  return best
}

/** CSV sencillo con comillas dobles (RFC 4180). */
export function parseCsv(text, delimiter = detectDelimiter(text)) {
  const source = String(text || '').replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += char
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => cells.some(Boolean))
}

/** «1.234,56», «-12,30», «12.30», «1,234.56», «(5,00)», «12,30-», «-12,30 €». */
export function parseAmountCell(value) {
  let text = String(value ?? '')
    .replace(/\s|€|eur/gi, '')
    .trim()
  if (!text) return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (text.endsWith('-')) {
    negative = true
    text = text.slice(0, -1)
  }
  if (text.startsWith('-')) {
    negative = !negative
    text = text.slice(1)
  } else if (text.startsWith('+')) text = text.slice(1)
  if (!/^[\d.,]+$/.test(text)) return null
  const lastComma = text.lastIndexOf(',')
  const lastDot = text.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.'
    const thousands = decimal === ',' ? '.' : ','
    text = text.split(thousands).join('').replace(decimal, '.')
  } else if (lastComma >= 0) {
    text = /^\d{1,3}(,\d{3})+$/.test(text)
      ? text.replace(/,/g, '')
      : text.replace(',', '.')
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, '')
  }
  const amount = Number(text)
  if (!Number.isFinite(amount)) return null
  return negative ? -amount : amount
}

/** «31/12/2026», «31-12-26», «31.12.2026», «2026-12-31», «2026-12-31 10:20:00». */
export function parseDateCell(value) {
  const text = String(value ?? '').trim()
  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text)
  let year
  let month
  let day
  if (match) {
    ;[, year, month, day] = match.map(Number)
  } else {
    match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/.exec(text)
    if (!match) return null
    ;[, day, month, year] = match.map(Number)
    if (year < 100) year += 2000
  }
  const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return dayNumber(date) === null ? null : date
}

const COLUMN_RULES = {
  fecha: {
    match: (h) => /\b(fecha|date|f)\b/.test(h),
    score: (h) =>
      /operacion|started|transaccion/.test(h)
        ? 3
        : /valor|completed/.test(h)
          ? 1
          : 2,
  },
  concepto: {
    match: (h) =>
      /\b(concepto|descripcion|description|detalle|movimiento|comercio|beneficiario|observaciones)\b/.test(
        h,
      ),
    score: (h) => (/^(concepto|descripcion|description)$/.test(h) ? 3 : 2),
  },
  importe: {
    match: (h) =>
      /\b(importe|amount|cantidad|monto)\b/.test(h) &&
      !/saldo|balance|original/.test(h),
    score: (h) => (/^(importe|amount)/.test(h) ? 3 : 2),
  },
  cargo: {
    match: (h) =>
      /\b(cargo|cargos|debe|salida|salidas|debito|adeudo)\b/.test(h),
    score: () => 2,
  },
  abono: {
    match: (h) =>
      /\b(abono|abonos|haber|entrada|entradas|credito|ingreso|ingresos)\b/.test(
        h,
      ),
    score: () => 2,
  },
  moneda: {
    match: (h) => /\b(moneda|currency|divisa)\b/.test(h),
    score: () => 2,
  },
  estado: { match: (h) => /\b(estado|state|status)\b/.test(h), score: () => 2 },
}

export function mapColumns(headers) {
  const folded = headers.map((header) => foldText(header))
  const mapping = {}
  for (const [field, rule] of Object.entries(COLUMN_RULES)) {
    let best = null
    folded.forEach((header, index) => {
      if (!header || !rule.match(header)) return
      if (Object.values(mapping).includes(index)) return
      const score = rule.score(header)
      if (!best || score > best.score) best = { index, score }
    })
    if (best) mapping[field] = best.index
  }
  return mapping
}

function isUsableMapping(mapping) {
  return (
    mapping.fecha !== undefined &&
    mapping.concepto !== undefined &&
    (mapping.importe !== undefined ||
      mapping.cargo !== undefined ||
      mapping.abono !== undefined)
  )
}

const SKIPPED_STATES =
  /revert|declin|fail|cancel|rechaz|anulad|pendiente|pending/

function hash(text) {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 16777619) >>> 0
    h2 = Math.imul(h2 ^ code, 2246822519) >>> 0
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')
}

/**
 * Lee un extracto CSV del banco y devuelve los movimientos listos para revisar.
 * No guarda nada: el usuario elige qué filas importar.
 */
export function readBankStatement(text) {
  const table = parseCsv(text)
  const headerIndex = table
    .slice(0, 25)
    .findIndex((cells) => isUsableMapping(mapColumns(cells)))
  if (headerIndex < 0) {
    return {
      ok: false,
      error:
        'No encontramos las columnas de fecha, concepto e importe. Descarga el extracto en formato CSV desde la web o la app de tu banco.',
      rows: [],
    }
  }
  const headers = table[headerIndex]
  const mapping = mapColumns(headers)
  const dataRows = table.slice(headerIndex + 1)
  if (dataRows.length > CSV_MAX_ROWS) {
    return {
      ok: false,
      error: `El archivo tiene ${dataRows.length} filas. Importa como máximo ${CSV_MAX_ROWS} de una vez (por ejemplo, un extracto por meses).`,
      rows: [],
    }
  }

  const seen = new Map()
  const rows = []
  let skipped = 0
  dataRows.forEach((cells, offset) => {
    const cell = (field) =>
      mapping[field] === undefined ? '' : cells[mapping[field]] || ''
    const fecha = parseDateCell(cell('fecha'))
    const concepto = cell('concepto').replace(/\s+/g, ' ').slice(0, 180)
    let amount = null
    if (mapping.importe !== undefined) amount = parseAmountCell(cell('importe'))
    if (
      amount === null &&
      (mapping.cargo !== undefined || mapping.abono !== undefined)
    ) {
      const cargo = parseAmountCell(cell('cargo'))
      const abono = parseAmountCell(cell('abono'))
      if (cargo !== null || abono !== null)
        amount = Math.abs(abono || 0) - Math.abs(cargo || 0)
    }
    const estado = foldText(cell('estado'))
    const moneda = cell('moneda').toUpperCase()
    if (!fecha || amount === null || !concepto || SKIPPED_STATES.test(estado)) {
      skipped += 1
      return
    }
    const cents = toCents(amount)
    if (cents === 0) {
      skipped += 1
      return
    }
    const tipo = cents < 0 ? 'gasto' : 'ingreso'
    const base = [fecha, Math.abs(cents), tipo, foldText(concepto)].join('|')
    const occurrence = (seen.get(base) || 0) + 1
    seen.set(base, occurrence)
    rows.push({
      line: headerIndex + offset + 2,
      fecha,
      concepto,
      monto: fromCents(Math.abs(cents)),
      tipo,
      moneda: moneda && moneda !== 'EUR' ? moneda : '',
      fingerprint: `${base}|${occurrence}`,
    })
  })

  return { ok: true, error: '', rows, skipped, headers, mapping }
}

/** Clave estable por fila y cuenta: reimportar el mismo extracto no duplica. */
export function importIdempotencyKey(row, accountId) {
  return `csv:${hash(`${accountId}|${row.fingerprint}`)}`
}

/** Marca filas que ya parecen registradas (misma fecha, importe y tipo en la cuenta). */
export function markLikelyDuplicates(
  rows,
  { expenses = [], incomes = [], accountId },
) {
  const existing = new Map()
  const add = (items, tipo) => {
    for (const item of items) {
      if (
        accountId &&
        item.cuentaId &&
        String(item.cuentaId) !== String(accountId)
      )
        continue
      const key = `${tipo}|${String(item.fecha).slice(0, 10)}|${toCents(item.monto || 0)}`
      existing.set(key, (existing.get(key) || 0) + 1)
    }
  }
  add(expenses, 'gasto')
  add(incomes, 'ingreso')
  return rows.map((row) => {
    const key = `${row.tipo}|${row.fecha}|${toCents(row.monto)}`
    const available = existing.get(key) || 0
    if (available > 0) existing.set(key, available - 1)
    return { ...row, posibleDuplicado: available > 0 }
  })
}
