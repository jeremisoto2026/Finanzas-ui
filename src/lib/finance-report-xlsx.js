// Informe de Excel con diseño profesional para los movimientos exportados:
// portada con logotipo, indicadores, reparto por categoría y por cuenta,
// evolución por semanas o meses, gráficos nativos y hojas de detalle.
// Las cifras del resumen son fórmulas sobre las hojas de detalle (con su
// valor ya calculado), así que el informe sigue cuadrando si se edita.

import { fromCents, toCents } from './finance-core.js'
import {
  absRef,
  buildWorkbook,
  createSheet,
  excelDate,
  mergeCells,
  setCell,
} from './xlsx-writer.js'

export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]
const SHORT_MONTHS = MONTHS.map((month) => month.slice(0, 3))

const COLORS = {
  income: '059669',
  expense: 'E11D48',
  palette: [
    '10B981',
    '0EA5E9',
    'F59E0B',
    '8B5CF6',
    'F43F5E',
    '14B8A6',
    'EC4899',
    '6366F1',
    '84CC16',
    'F97316',
    '64748B',
    '06B6D4',
  ],
}

// Índices de estilo (cellXfs) definidos en STYLES_XML.
const S = {
  title: 1,
  subtitle: 2,
  header: 3,
  headerNum: 4,
  text: 5,
  textBand: 6,
  date: 7,
  dateBand: 8,
  money: 9,
  moneyBand: 10,
  percent: 11,
  percentBand: 12,
  integer: 13,
  integerBand: 14,
  totalLabel: 15,
  totalMoney: 16,
  totalPercent: 17,
  totalInteger: 18,
  section: 19,
  rule: 20,
  kpiLabel: 21,
  kpiMoney: 22,
  kpiBalance: 23,
  kpiPercent: 24,
  kpiInteger: 25,
  kpiText: 26,
  note: 27,
  headerCenter: 28,
  balance: 29,
  balanceBand: 30,
  totalBalance: 31,
  titleSmall: 32,
}

const xf = (numFmt, font, fill, border, align = '') =>
  `<xf numFmtId="${numFmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"` +
  `${numFmt ? ' applyNumberFormat="1"' : ''} applyFont="1"${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}` +
  (align ? ` applyAlignment="1"><alignment ${align}/></xf>` : '/>')

const font = (size, color, extra = '') =>
  `<font>${extra}<sz val="${size}"/><color rgb="FF${color}"/><name val="Calibri"/><family val="2"/></font>`
const solid = (color) =>
  `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`
const side = (name, style, color) =>
  style
    ? `<${name} style="${style}"><color rgb="FF${color}"/></${name}>`
    : `<${name}/>`
const border = ({ left, top, bottom } = {}) =>
  `<border>${side('left', left?.[0], left?.[1])}<right/>${side('top', top?.[0], top?.[1])}${side('bottom', bottom?.[0], bottom?.[1])}<diagonal/></border>`

const MONEY = '#,##0.00\\ &quot;€&quot;'
const STYLES_XML =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="5">' +
  `<numFmt numFmtId="164" formatCode="${MONEY}"/>` +
  '<numFmt numFmtId="165" formatCode="0.0%"/>' +
  '<numFmt numFmtId="166" formatCode="dd/mm/yyyy"/>' +
  `<numFmt numFmtId="167" formatCode="[Color10]${MONEY};[Red]\\-${MONEY}"/>` +
  '<numFmt numFmtId="168" formatCode="#,##0"/>' +
  '</numFmts>' +
  '<fonts count="12">' +
  font(11, '1E293B') + // 0
  font(20, '0F172A', '<b/>') + // 1 título
  font(10, '64748B') + // 2 subtítulo
  font(10, 'FFFFFF', '<b/>') + // 3 cabecera
  font(10, '1E293B') + // 4 cuerpo
  font(10, '0F172A', '<b/>') + // 5 total
  font(9, '64748B', '<b/>') + // 6 etiqueta indicador
  font(14, '0F172A', '<b/>') + // 7 valor indicador
  font(13, '047857', '<b/>') + // 8 sección
  font(9, '94A3B8', '<i/>') + // 9 nota
  font(9, '94A3B8') + // 10
  font(16, '0F172A', '<b/>') + // 11 título de hoja de detalle
  '</fonts>' +
  '<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  solid('0F172A') + // 2 cabecera
  solid('F8FAFC') + // 3 banda
  solid('E2E8F0') + // 4 total
  solid('ECFDF5') + // 5 indicador
  '</fills>' +
  '<borders count="5">' +
  border() +
  border({ bottom: ['thin', 'E2E8F0'] }) + // 1 cuerpo
  border({ top: ['thin', '0F172A'], bottom: ['double', '0F172A'] }) + // 2 total
  border({ bottom: ['medium', '10B981'] }) + // 3 sección / línea
  border({ left: ['thick', '10B981'], bottom: ['thin', 'D1FAE5'] }) + // 4 indicador
  '</borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="33">' +
  xf(0, 0, 0, 0) + // 0
  xf(0, 1, 0, 0, 'vertical="center" indent="6"') + // 1 título
  xf(0, 2, 0, 0, 'vertical="center" indent="9"') + // 2 subtítulo
  xf(0, 3, 2, 0, 'vertical="center" indent="1"') + // 3 cabecera
  xf(0, 3, 2, 0, 'horizontal="right" vertical="center"') + // 4
  xf(0, 4, 0, 1, 'vertical="center" indent="1"') + // 5 texto
  xf(0, 4, 3, 1, 'vertical="center" indent="1"') + // 6
  xf(166, 4, 0, 1, 'horizontal="center" vertical="center"') + // 7 fecha
  xf(166, 4, 3, 1, 'horizontal="center" vertical="center"') + // 8
  xf(164, 4, 0, 1, 'vertical="center"') + // 9 importe
  xf(164, 4, 3, 1, 'vertical="center"') + // 10
  xf(165, 4, 0, 1, 'horizontal="right" vertical="center"') + // 11 porcentaje
  xf(165, 4, 3, 1, 'horizontal="right" vertical="center"') + // 12
  xf(168, 4, 0, 1, 'horizontal="center" vertical="center"') + // 13 entero
  xf(168, 4, 3, 1, 'horizontal="center" vertical="center"') + // 14
  xf(0, 5, 4, 2, 'vertical="center" indent="1"') + // 15 total
  xf(164, 5, 4, 2, 'vertical="center"') + // 16
  xf(165, 5, 4, 2, 'horizontal="right" vertical="center"') + // 17
  xf(168, 5, 4, 2, 'horizontal="center" vertical="center"') + // 18
  xf(0, 8, 0, 3, 'vertical="bottom"') + // 19 sección
  xf(0, 0, 0, 3) + // 20 línea
  xf(0, 6, 5, 4, 'vertical="center" indent="1"') + // 21 etiqueta indicador
  xf(164, 7, 5, 4, 'horizontal="right" vertical="center" indent="1"') + // 22
  xf(167, 7, 5, 4, 'horizontal="right" vertical="center" indent="1"') + // 23
  xf(165, 7, 5, 4, 'horizontal="right" vertical="center" indent="1"') + // 24
  xf(168, 7, 5, 4, 'horizontal="right" vertical="center" indent="1"') + // 25
  xf(0, 5, 5, 4, 'horizontal="right" vertical="center" indent="1"') + // 26
  xf(0, 9, 0, 0, 'vertical="top" wrapText="1"') + // 27 nota
  xf(0, 3, 2, 0, 'horizontal="center" vertical="center"') + // 28
  xf(167, 4, 0, 1, 'vertical="center"') + // 29 saldo
  xf(167, 4, 3, 1, 'vertical="center"') + // 30
  xf(167, 5, 4, 2, 'vertical="center"') + // 31
  xf(0, 11, 0, 0, 'vertical="center"') + // 32 título pequeño
  '</cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
  '<dxfs count="0"/><tableStyles count="0"/>' +
  '</styleSheet>'

// ——— Utilidades de fechas y agrupación ———

const isoDate = (value) => String(value || '').slice(0, 10)
const longDate = (iso) => {
  const [y, m, d] = isoDate(iso).split('-').map(Number)
  return y ? `${d} de ${MONTHS[m - 1]} de ${y}` : ''
}
const shortDate = (iso) => {
  const [, m, d] = isoDate(iso).split('-').map(Number)
  return `${d} ${SHORT_MONTHS[m - 1]}`
}
const addDays = (iso, days) => {
  const [y, m, d] = isoDate(iso).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
const daysBetween = (start, end) => excelDate(end) - excelDate(start) + 1

function normalizeRows(rows) {
  return (rows || [])
    .map((row) => ({
      fecha: isoDate(row.fecha),
      concepto: String(row.concepto || '').trim() || 'Sin concepto',
      categoria: String(row.categoria || '').trim() || 'Sin categoría',
      cuenta: String(row.cuenta || '').trim() || 'Sin cuenta',
      metodo: String(row.metodo || '').trim(),
      cents: Math.abs(toCents(row.monto ?? 0)),
    }))
    .filter((row) => excelDate(row.fecha) !== null)
    .sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) || a.concepto.localeCompare(b.concepto),
    )
}

function groupCents(rows, key) {
  const groups = new Map()
  for (const row of rows) {
    const name = row[key]
    const group = groups.get(name) || { name, cents: 0, count: 0 }
    group.cents += row.cents
    group.count += 1
    groups.set(name, group)
  }
  return [...groups.values()].sort(
    (a, b) => b.cents - a.cents || a.name.localeCompare(b.name),
  )
}

/** Filas de la primera página del resumen (cabecera, KPI y dos gráficos). */
const FIRST_PAGE_ROWS = 33

/** Tramos del periodo: semanas si dura hasta dos meses, si no meses. */
export function reportPeriods(start, end) {
  const periods = []
  if (daysBetween(start, end) <= 62) {
    for (let from = start; from <= end; from = addDays(from, 7)) {
      const to = addDays(from, 6) < end ? addDays(from, 6) : end
      const sameMonth = from.slice(0, 7) === to.slice(0, 7)
      const label = sameMonth
        ? `${Number(from.slice(8))}–${shortDate(to)}`
        : `${shortDate(from)} – ${shortDate(to)}`
      periods.push({ from, to, label })
    }
    return { unit: 'semana', periods }
  }
  let cursor = `${start.slice(0, 7)}-01`
  while (cursor <= end) {
    const [y, m] = cursor.split('-').map(Number)
    const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
    periods.push({
      from: cursor < start ? start : cursor,
      to: addDays(next, -1) > end ? end : addDays(next, -1),
      label: `${SHORT_MONTHS[m - 1]} ${y}`,
    })
    cursor = next
  }
  return { unit: 'mes', periods }
}

// ——— Hojas de detalle ———

const DETAIL_FIRST_ROW = 4 // fila 5 en Excel

function detailSheet(name, rows, { title, period, amountLabel, color }) {
  const sheet = createSheet(name)
  sheet.tabColor = color
  sheet.widths = [12, 46, 22, 18, 16, 16]
  sheet.freezeRows = 4
  sheet.printTitleRows = [4, 4]
  sheet.heights.set(0, 28)
  sheet.heights.set(3, 22)
  setCell(sheet, 0, 0, { value: title, style: S.titleSmall })
  setCell(sheet, 1, 0, {
    value: `${period} · ${rows.length} ${rows.length === 1 ? 'movimiento' : 'movimientos'}`,
    style: 0,
  })
  const headers = ['Fecha', 'Concepto', 'Categoría', 'Cuenta', 'Método']
  headers.forEach((header, col) =>
    setCell(sheet, 3, col, {
      value: header,
      style: col === 0 ? S.headerCenter : S.header,
    }),
  )
  setCell(sheet, 3, 5, { value: amountLabel, style: S.headerNum })

  rows.forEach((row, index) => {
    const r = DETAIL_FIRST_ROW + index
    const band = index % 2 === 1
    setCell(sheet, r, 0, {
      value: excelDate(row.fecha),
      style: band ? S.dateBand : S.date,
    })
    setCell(sheet, r, 1, {
      value: row.concepto,
      style: band ? S.textBand : S.text,
    })
    setCell(sheet, r, 2, {
      value: row.categoria,
      style: band ? S.textBand : S.text,
    })
    setCell(sheet, r, 3, {
      value: row.cuenta,
      style: band ? S.textBand : S.text,
    })
    setCell(sheet, r, 4, {
      value: row.metodo,
      style: band ? S.textBand : S.text,
    })
    setCell(sheet, r, 5, {
      value: fromCents(row.cents),
      style: band ? S.moneyBand : S.money,
    })
  })
  const lastRow = DETAIL_FIRST_ROW + Math.max(rows.length, 1) - 1
  const totalRow = lastRow + 1
  sheet.heights.set(totalRow, 20)
  setCell(sheet, totalRow, 0, {
    value: `${rows.length} ${rows.length === 1 ? 'movimiento' : 'movimientos'}`,
    style: S.totalLabel,
  })
  mergeCells(sheet, totalRow, 0, totalRow, 1)
  setCell(sheet, totalRow, 1, { value: '', style: S.totalLabel })
  for (const col of [2, 3])
    setCell(sheet, totalRow, col, { value: '', style: S.totalLabel })
  setCell(sheet, totalRow, 4, { value: 'Total', style: S.totalLabel })
  setCell(sheet, totalRow, 5, {
    formula: `SUBTOTAL(109,F${DETAIL_FIRST_ROW + 1}:F${lastRow + 1})`,
    value: fromCents(rows.reduce((sum, row) => sum + row.cents, 0)),
    style: S.totalMoney,
  })
  sheet.autoFilter = `A4:F${lastRow + 1}`
  return {
    sheet,
    ranges: {
      date: `'${name}'!$A$${DETAIL_FIRST_ROW + 1}:$A$${lastRow + 1}`,
      category: `'${name}'!$C$${DETAIL_FIRST_ROW + 1}:$C$${lastRow + 1}`,
      account: `'${name}'!$D$${DETAIL_FIRST_ROW + 1}:$D$${lastRow + 1}`,
      amount: `'${name}'!$F$${DETAIL_FIRST_ROW + 1}:$F$${lastRow + 1}`,
    },
  }
}

// ——— Hoja de resumen ———

function sectionTitle(sheet, row, text) {
  sheet.heights.set(row, 24)
  setCell(sheet, row, 0, { value: text, style: S.section })
  for (let col = 1; col <= 3; col += 1)
    setCell(sheet, row, col, { value: '', style: S.section })
}

function kpiRow(sheet, row, label, cell) {
  sheet.heights.set(row, 24)
  setCell(sheet, row, 0, { value: label, style: S.kpiLabel })
  setCell(sheet, row, 1, cell)
  for (let col = 2; col <= 3; col += 1)
    setCell(sheet, row, col, { value: '', style: cell.style })
  mergeCells(sheet, row, 1, row, 3)
}

/**
 * Tabla «por categoría»: Categoría · Importe · % · Movimientos.
 * Devuelve la fila siguiente y las referencias para el gráfico.
 */
function categoryTable(sheet, startRow, title, groups, ranges, totalCents) {
  sectionTitle(sheet, startRow, title)
  const header = startRow + 1
  sheet.heights.set(header, 20)
  ;['Categoría', 'Importe', '% del total', 'Movimientos'].forEach((text, col) =>
    setCell(sheet, header, col, {
      value: text,
      style: col === 0 ? S.header : col === 3 ? S.headerCenter : S.headerNum,
    }),
  )
  const first = header + 1
  const rows = groups.length
    ? groups
    : [{ name: 'Sin movimientos', cents: 0, count: 0 }]
  const total = first + rows.length
  rows.forEach((group, index) => {
    const r = first + index
    const band = index % 2 === 1
    const nameRef = absRef(r, 0).replace(/\$/g, '')
    setCell(sheet, r, 0, {
      value: group.name,
      style: band ? S.textBand : S.text,
    })
    setCell(sheet, r, 1, {
      formula: `SUMPRODUCT((${ranges.category}=${nameRef})*${ranges.amount})`,
      value: fromCents(group.cents),
      style: band ? S.moneyBand : S.money,
    })
    setCell(sheet, r, 2, {
      formula: `IF($B$${total + 1}=0,0,B${r + 1}/$B$${total + 1})`,
      value: totalCents ? group.cents / totalCents : 0,
      style: band ? S.percentBand : S.percent,
    })
    setCell(sheet, r, 3, {
      formula: `SUMPRODUCT(--(${ranges.category}=${nameRef}))`,
      value: group.count,
      style: band ? S.integerBand : S.integer,
    })
  })
  sheet.heights.set(total, 20)
  setCell(sheet, total, 0, { value: 'Total', style: S.totalLabel })
  setCell(sheet, total, 1, {
    formula: `SUM(B${first + 1}:B${total})`,
    value: fromCents(totalCents),
    style: S.totalMoney,
  })
  setCell(sheet, total, 2, {
    formula: `IF(B${total + 1}=0,0,1)`,
    value: totalCents ? 1 : 0,
    style: S.totalPercent,
  })
  setCell(sheet, total, 3, {
    formula: `SUM(D${first + 1}:D${total})`,
    value: rows.reduce((sum, group) => sum + group.count, 0),
    style: S.totalInteger,
  })
  return {
    next: total + 2,
    labelsRef: `'Resumen'!${absRef(first, 0)}:${absRef(total - 1, 0)}`,
    valuesRef: `'Resumen'!${absRef(first, 1)}:${absRef(total - 1, 1)}`,
    labels: rows.map((group) => group.name),
    values: rows.map((group) => fromCents(group.cents)),
    totalRef: `B${total + 1}`,
  }
}

function sumBetween(ranges, from, to) {
  return `SUMPRODUCT((${ranges.date}>=${excelDate(from)})*(${ranges.date}<=${excelDate(to)})*${ranges.amount})`
}
const centsBetween = (rows, from, to) =>
  rows
    .filter((row) => row.fecha >= from && row.fecha <= to)
    .reduce((sum, row) => sum + row.cents, 0)

/**
 * Crea el informe .xlsx.
 * @param {{
 *   kind: 'expense' | 'income' | 'both',
 *   expenses?: any[], incomes?: any[],
 *   range?: { start?: string, end?: string } | null,
 *   logoPng?: Uint8Array | null,
 *   today?: string,
 * }} options
 * @returns {Uint8Array}
 */
export function buildFinanceReportXlsx({
  kind,
  expenses = [],
  incomes = [],
  range = null,
  logoPng = null,
  today = new Date().toISOString().slice(0, 10),
}) {
  const showExpenses = kind !== 'income'
  const showIncomes = kind !== 'expense'
  const gastos = showExpenses ? normalizeRows(expenses) : []
  const ingresos = showIncomes ? normalizeRows(incomes) : []
  const allDates = [...gastos, ...ingresos].map((row) => row.fecha).sort()
  const start = isoDate(range?.start) || allDates[0] || isoDate(today)
  const end = isoDate(range?.end) || allDates[allDates.length - 1] || start
  const period =
    start === end
      ? `Día ${longDate(start)}`
      : `Del ${longDate(start)} al ${longDate(end)}`
  const days = Math.max(1, daysBetween(start, end))
  const title =
    kind === 'expense'
      ? 'Informe de gastos'
      : kind === 'income'
        ? 'Informe de ingresos'
        : 'Informe de gastos e ingresos'

  const detail = {}
  if (showExpenses)
    detail.expense = detailSheet('Gastos', gastos, {
      title: 'Detalle de gastos',
      period,
      amountLabel: 'Importe pagado',
      color: COLORS.expense,
    })
  if (showIncomes)
    detail.income = detailSheet('Ingresos', ingresos, {
      title: 'Detalle de ingresos',
      period,
      amountLabel: 'Importe recibido',
      color: COLORS.income,
    })

  const sheet = createSheet('Resumen')
  sheet.tabColor = '0F172A'
  sheet.widths = [34, 17, 13, 14, 3, 10, 10, 10, 10, 10, 10, 10, 10]
  sheet.heights.set(0, 8)
  sheet.heights.set(1, 32)
  sheet.heights.set(2, 18)
  sheet.heights.set(3, 18)
  sheet.heights.set(4, 6)
  setCell(sheet, 1, 0, { value: title, style: S.title })
  setCell(sheet, 2, 0, { value: period, style: S.subtitle })
  setCell(sheet, 3, 0, {
    value: `Generado el ${longDate(today)} con Finanzas · Importes en euros`,
    style: S.subtitle,
  })
  for (let col = 0; col <= 12; col += 1)
    setCell(sheet, 4, col, { value: '', style: S.rule })
  if (logoPng)
    sheet.images.push({
      png: logoPng,
      name: 'Logotipo',
      description: 'Logotipo de Finanzas',
      at: { col: 0, row: 1, colOffPx: 4, rowOffPx: 4 },
      widthPx: 58,
      heightPx: 58,
    })

  const expenseCents = gastos.reduce((sum, row) => sum + row.cents, 0)
  const incomeCents = ingresos.reduce((sum, row) => sum + row.cents, 0)
  const expenseGroups = groupCents(gastos, 'categoria')
  const incomeGroups = groupCents(ingresos, 'categoria')

  // Indicadores
  let row = 6
  sectionTitle(sheet, row, 'Resumen del periodo')
  row += 1
  const kpiRefs = {}
  if (showIncomes) {
    kpiRefs.income = `B${row + 1}`
    kpiRow(sheet, row++, 'Ingresos totales', {
      formula: `SUM(${detail.income.ranges.amount})`,
      value: fromCents(incomeCents),
      style: S.kpiMoney,
    })
  }
  if (showExpenses) {
    kpiRefs.expense = `B${row + 1}`
    kpiRow(sheet, row++, 'Gastos totales', {
      formula: `SUM(${detail.expense.ranges.amount})`,
      value: fromCents(expenseCents),
      style: S.kpiMoney,
    })
  }
  if (showIncomes && showExpenses) {
    const balanceRef = `B${row + 1}`
    kpiRow(sheet, row++, 'Balance (ingresos − gastos)', {
      formula: `${kpiRefs.income}-${kpiRefs.expense}`,
      value: fromCents(incomeCents - expenseCents),
      style: S.kpiBalance,
    })
    kpiRow(sheet, row++, 'Tasa de ahorro', {
      formula: `IF(${kpiRefs.income}=0,0,${balanceRef}/${kpiRefs.income})`,
      value: incomeCents ? (incomeCents - expenseCents) / incomeCents : 0,
      style: S.kpiPercent,
    })
  }
  const counted = [...gastos, ...ingresos].length
  kpiRow(sheet, row++, 'Número de movimientos', {
    formula: [
      showExpenses ? `COUNT(${detail.expense.ranges.amount})` : null,
      showIncomes ? `COUNT(${detail.income.ranges.amount})` : null,
    ]
      .filter(Boolean)
      .join('+'),
    value: counted,
    style: S.kpiInteger,
  })
  const mainRef = showExpenses ? kpiRefs.expense : kpiRefs.income
  const mainCents = showExpenses ? expenseCents : incomeCents
  const mainCount = showExpenses ? gastos.length : ingresos.length
  kpiRow(
    sheet,
    row++,
    showExpenses ? 'Gasto medio diario' : 'Ingreso medio diario',
    {
      formula: `${mainRef}/${days}`,
      value: Math.round(mainCents / days) / 100,
      style: S.kpiMoney,
    },
  )
  if (!(showIncomes && showExpenses))
    kpiRow(
      sheet,
      row++,
      showExpenses
        ? 'Gasto medio por movimiento'
        : 'Ingreso medio por movimiento',
      {
        formula: `IF(${mainCount ? `COUNT(${(showExpenses ? detail.expense : detail.income).ranges.amount})` : 0}=0,0,${mainRef}/COUNT(${(showExpenses ? detail.expense : detail.income).ranges.amount}))`,
        value: mainCount ? Math.round(mainCents / mainCount) / 100 : 0,
        style: S.kpiMoney,
      },
    )
  const topGroup = (showExpenses ? expenseGroups : incomeGroups)[0]
  if (topGroup)
    kpiRow(
      sheet,
      row++,
      showExpenses ? 'Categoría con más gasto' : 'Principal fuente de ingresos',
      {
        value: `${topGroup.name} · ${Math.round((topGroup.cents / (mainCents || 1)) * 100)} %`,
        style: S.kpiText,
      },
    )
  row += 1

  // Tablas por categoría
  const charts = []
  let expenseTable = null
  let incomeTable = null
  if (showExpenses) {
    expenseTable = categoryTable(
      sheet,
      row,
      'Gastos por categoría',
      expenseGroups,
      detail.expense.ranges,
      expenseCents,
    )
    row = expenseTable.next
  }
  if (showIncomes) {
    // Con gastos e ingresos, los ingresos empiezan en la segunda página.
    if (showExpenses && row < FIRST_PAGE_ROWS) row = FIRST_PAGE_ROWS
    incomeTable = categoryTable(
      sheet,
      row,
      'Ingresos por categoría',
      incomeGroups,
      detail.income.ranges,
      incomeCents,
    )
    row = incomeTable.next
  }

  // Evolución
  const { unit, periods } = reportPeriods(start, end)
  sectionTitle(
    sheet,
    row,
    unit === 'semana' ? 'Evolución por semanas' : 'Evolución por meses',
  )
  const evoHeader = row + 1
  sheet.heights.set(evoHeader, 20)
  const evoColumns = [
    unit === 'semana' ? 'Semana' : 'Mes',
    ...(showIncomes ? ['Ingresos'] : []),
    ...(showExpenses ? ['Gastos'] : []),
    ...(showIncomes && showExpenses ? ['Balance'] : []),
  ]
  evoColumns.forEach((text, col) =>
    setCell(sheet, evoHeader, col, {
      value: text,
      style: col === 0 ? S.header : S.headerNum,
    }),
  )
  const evoFirst = evoHeader + 1
  periods.forEach((p, index) => {
    const r = evoFirst + index
    const band = index % 2 === 1
    let col = 0
    setCell(sheet, r, col++, {
      value: p.label,
      style: band ? S.textBand : S.text,
    })
    const incomeCol = showIncomes ? col : null
    if (showIncomes)
      setCell(sheet, r, col++, {
        formula: sumBetween(detail.income.ranges, p.from, p.to),
        value: fromCents(centsBetween(ingresos, p.from, p.to)),
        style: band ? S.moneyBand : S.money,
      })
    const expenseCol = showExpenses ? col : null
    if (showExpenses)
      setCell(sheet, r, col++, {
        formula: sumBetween(detail.expense.ranges, p.from, p.to),
        value: fromCents(centsBetween(gastos, p.from, p.to)),
        style: band ? S.moneyBand : S.money,
      })
    if (showIncomes && showExpenses)
      setCell(sheet, r, col++, {
        formula: `${absRef(r, incomeCol).replace(/\$/g, '')}-${absRef(r, expenseCol).replace(/\$/g, '')}`,
        value: fromCents(
          centsBetween(ingresos, p.from, p.to) -
            centsBetween(gastos, p.from, p.to),
        ),
        style: band ? S.balanceBand : S.balance,
      })
  })
  const evoLast = evoFirst + periods.length - 1
  const evoSeries = []
  let seriesCol = 1
  if (showIncomes) {
    evoSeries.push({
      name: 'Ingresos',
      nameRef: `'Resumen'!${absRef(evoHeader, seriesCol)}`,
      valuesRef: `'Resumen'!${absRef(evoFirst, seriesCol)}:${absRef(evoLast, seriesCol)}`,
      values: periods.map((p) =>
        fromCents(centsBetween(ingresos, p.from, p.to)),
      ),
      color: COLORS.income,
    })
    seriesCol += 1
  }
  if (showExpenses)
    evoSeries.push({
      name: 'Gastos',
      nameRef: `'Resumen'!${absRef(evoHeader, seriesCol)}`,
      valuesRef: `'Resumen'!${absRef(evoFirst, seriesCol)}:${absRef(evoLast, seriesCol)}`,
      values: periods.map((p) => fromCents(centsBetween(gastos, p.from, p.to))),
      color: COLORS.expense,
    })
  row = evoLast + 2

  // Por cuenta
  sectionTitle(sheet, row, 'Por cuenta')
  const accHeader = row + 1
  sheet.heights.set(accHeader, 20)
  const accColumns = [
    'Cuenta',
    ...(showIncomes ? ['Ingresos'] : []),
    ...(showExpenses ? ['Gastos'] : []),
    ...(showIncomes && showExpenses ? ['Neto'] : ['% del total']),
  ]
  accColumns.forEach((text, col) =>
    setCell(sheet, accHeader, col, {
      value: text,
      style: col === 0 ? S.header : S.headerNum,
    }),
  )
  const accounts = [
    ...new Set([...gastos, ...ingresos].map((r) => r.cuenta)),
  ].sort((a, b) => a.localeCompare(b))
  const accFirst = accHeader + 1
  const accountList = accounts.length ? accounts : ['Sin movimientos']
  accountList.forEach((account, index) => {
    const r = accFirst + index
    const band = index % 2 === 1
    const nameRef = absRef(r, 0).replace(/\$/g, '')
    const inCents = ingresos
      .filter((x) => x.cuenta === account)
      .reduce((s, x) => s + x.cents, 0)
    const outCents = gastos
      .filter((x) => x.cuenta === account)
      .reduce((s, x) => s + x.cents, 0)
    let col = 0
    setCell(sheet, r, col++, {
      value: account,
      style: band ? S.textBand : S.text,
    })
    if (showIncomes)
      setCell(sheet, r, col++, {
        formula: `SUMPRODUCT((${detail.income.ranges.account}=${nameRef})*${detail.income.ranges.amount})`,
        value: fromCents(inCents),
        style: band ? S.moneyBand : S.money,
      })
    if (showExpenses)
      setCell(sheet, r, col++, {
        formula: `SUMPRODUCT((${detail.expense.ranges.account}=${nameRef})*${detail.expense.ranges.amount})`,
        value: fromCents(outCents),
        style: band ? S.moneyBand : S.money,
      })
    if (showIncomes && showExpenses)
      setCell(sheet, r, col++, {
        formula: `B${r + 1}-C${r + 1}`,
        value: fromCents(inCents - outCents),
        style: band ? S.balanceBand : S.balance,
      })
    else
      setCell(sheet, r, col++, {
        formula: `IF(${mainRef}=0,0,B${r + 1}/${mainRef})`,
        value: mainCents ? (showExpenses ? outCents : inCents) / mainCents : 0,
        style: band ? S.percentBand : S.percent,
      })
  })
  row = accFirst + accountList.length + 1

  setCell(sheet, row, 0, {
    value:
      'Las cifras del resumen se calculan con fórmulas a partir de las hojas de detalle: si corriges un importe o una categoría allí, este resumen se actualiza solo.',
    style: S.note,
  })
  mergeCells(sheet, row, 0, row, 3)
  sheet.heights.set(row, 30)

  // Gráficos a la derecha de las tablas
  let chartRow = 6
  const place = (chart, height) => {
    charts.push({
      ...chart,
      from: { col: 5, row: chartRow },
      to: { col: 13, row: chartRow + height },
    })
    chartRow += height + 1
  }
  const expenseDoughnut = expenseTable &&
    expenseGroups.length && {
      type: 'doughnut',
      title: 'Reparto de gastos por categoría',
      seriesName: 'Gastos',
      labelsRef: expenseTable.labelsRef,
      valuesRef: expenseTable.valuesRef,
      labels: expenseTable.labels,
      values: expenseTable.values,
      colors: COLORS.palette,
    }
  const incomeDoughnut = incomeTable &&
    incomeGroups.length && {
      type: 'doughnut',
      title: 'Reparto de ingresos por categoría',
      seriesName: 'Ingresos',
      labelsRef: incomeTable.labelsRef,
      valuesRef: incomeTable.valuesRef,
      labels: incomeTable.labels,
      values: incomeTable.values,
      colors: [
        ...COLORS.palette.slice(0, 1),
        ...COLORS.palette.slice(5),
        ...COLORS.palette.slice(1, 5),
      ],
    }
  const evolution = periods.length && {
    type: 'column',
    title:
      showIncomes && showExpenses
        ? `Ingresos y gastos por ${unit}`
        : `${showExpenses ? 'Gastos' : 'Ingresos'} por ${unit}`,
    labelsRef: `'Resumen'!${absRef(evoFirst, 0)}:${absRef(evoLast, 0)}`,
    labels: periods.map((p) => p.label),
    series: evoSeries,
  }
  // Primera página: el reparto principal y la evolución. Si hay un segundo
  // reparto, empieza página nueva para que ningún gráfico quede partido.
  const firstDoughnut = expenseDoughnut || incomeDoughnut
  if (firstDoughnut) place(firstDoughnut, 14)
  if (evolution) place(evolution, 11)
  if (expenseDoughnut && incomeDoughnut) {
    chartRow = Math.max(chartRow, FIRST_PAGE_ROWS)
    place(incomeDoughnut, 16)
  }
  if (showIncomes && showExpenses) sheet.rowBreaks = [FIRST_PAGE_ROWS]
  sheet.charts = charts
  sheet.printTitleRows = null
  sheet.landscape = true

  const sheets = [
    sheet,
    ...(detail.expense ? [detail.expense.sheet] : []),
    ...(detail.income ? [detail.income.sheet] : []),
  ]
  return buildWorkbook({
    sheets,
    styles: STYLES_XML,
    title: `${title} · ${period}`,
  })
}

/** Nombre del archivo, válido también para Android. */
export function financeReportFileName(kind, range) {
  const label =
    kind === 'expense'
      ? 'gastos'
      : kind === 'income'
        ? 'ingresos'
        : 'gastos-e-ingresos'
  const parts = [
    'finanzas',
    'informe',
    label,
    range?.start,
    range?.end && range.end !== range.start ? range.end : null,
  ]
  return (
    parts
      .filter(Boolean)
      .join('_')
      .replace(/[^A-Za-z0-9._-]/g, '-') + '.xlsx'
  )
}
