import { toCents } from './finance-core.js'

const KIND_LABELS = { expense: 'gastos', income: 'ingresos' }

/**
 * Celda CSV segura: entre comillas si lleva separador, comillas o saltos de
 * línea, y neutralizando fórmulas (=, +, -, @) para que Excel no las ejecute.
 */
export function csvCell(value) {
  let text = value == null ? '' : String(value)
  // También con espacios delante: Excel ignora los espacios de " =fórmula".
  if (/^\s*[=+\-@]|^[\t\r\n]/.test(text)) text = `'${text}`
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** Importe con coma decimal y sin separador de miles: 1234,5 → "1234,50". */
export function csvAmount(value) {
  const cents = toCents(value)
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`
}

/**
 * CSV del listado filtrado, pensado para Excel en español: separador «;»,
 * coma decimal y BOM UTF-8 para que las tildes se lean bien.
 */
export function buildMovementsCsv(rows, kind = 'expense') {
  const headers = [
    'Fecha',
    'Concepto',
    'Categoría',
    'Cuenta',
    'Método',
    kind === 'income' ? 'Importe recibido (€)' : 'Importe pagado (€)',
  ]
  const lines = rows.map((row) =>
    [
      String(row.fecha || '').slice(0, 10),
      row.concepto,
      row.categoria,
      row.cuenta,
      row.metodo,
      csvAmount(row.monto),
    ]
      .map(csvCell)
      .join(';'),
  )
  return '﻿' + [headers.map(csvCell).join(';'), ...lines].join('\r\n')
}

/** Nombre válido para Android (solo letras, números, punto, guion y guion bajo). */
export function movementsFileName(kind, range) {
  const parts = [
    'finanzas',
    KIND_LABELS[kind] || 'movimientos',
    range?.start,
    range?.end && range.end !== range.start ? range.end : null,
  ]
  return (
    parts
      .filter(Boolean)
      .join('_')
      .replace(/[^A-Za-z0-9._-]/g, '-') + '.csv'
  )
}
