// Escritor mínimo de archivos .xlsx (Office Open XML) sin dependencias.
// Genera hojas con estilos, celdas combinadas, fórmulas con su valor ya
// calculado, imágenes y gráficos nativos de Excel. El ZIP se guarda sin
// compresión: Excel, LibreOffice, Numbers y Google Sheets lo abren igual.

const encoder = new TextEncoder()

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(bytes) {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1)
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/**
 * Empaqueta archivos en un ZIP sin compresión.
 * @param {Array<{ name: string, data: string | Uint8Array }>} files
 */
export function zipStore(files) {
  const chunks = []
  const central = []
  let offset = 0
  for (const file of files) {
    const name = encoder.encode(file.name)
    const data =
      typeof file.data === 'string' ? encoder.encode(file.data) : file.data
    const crc = crc32(data)
    const local = new Uint8Array(30 + name.length)
    const lv = new DataView(local.buffer)
    lv.setUint32(0, 0x04034b50, true)
    lv.setUint16(4, 20, true)
    lv.setUint16(6, 0x0800, true) // nombres en UTF-8
    lv.setUint16(12, 0x21, true) // 1 de enero de 1980
    lv.setUint32(14, crc, true)
    lv.setUint32(18, data.length, true)
    lv.setUint32(22, data.length, true)
    lv.setUint16(26, name.length, true)
    local.set(name, 30)
    chunks.push(local, data)

    const entry = new Uint8Array(46 + name.length)
    const cv = new DataView(entry.buffer)
    cv.setUint32(0, 0x02014b50, true)
    cv.setUint16(4, 20, true)
    cv.setUint16(6, 20, true)
    cv.setUint16(8, 0x0800, true)
    cv.setUint16(14, 0x21, true)
    cv.setUint32(16, crc, true)
    cv.setUint32(20, data.length, true)
    cv.setUint32(24, data.length, true)
    cv.setUint16(28, name.length, true)
    cv.setUint32(42, offset, true)
    entry.set(name, 46)
    central.push(entry)
    offset += local.length + data.length
  }
  const centralSize = central.reduce((sum, entry) => sum + entry.length, 0)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(8, files.length, true)
  ev.setUint16(10, files.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, offset, true)

  const all = [...chunks, ...central, end]
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0))
  let position = 0
  for (const part of all) {
    out.set(part, position)
    position += part.length
  }
  return out
}

/** Escapa texto para XML y quita los caracteres de control no permitidos. */
export function xmlText(value) {
  return (
    String(value ?? '')
      // eslint-disable-next-line no-control-regex -- XML 1.0 no admite estos caracteres
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  )
}

/** Letra de columna (0 → A, 26 → AA). */
export function colName(index) {
  let name = ''
  let n = index + 1
  while (n > 0) {
    const rest = (n - 1) % 26
    name = String.fromCharCode(65 + rest) + name
    n = Math.floor((n - 1) / 26)
  }
  return name
}

/** Referencia de celda (fila y columna desde 0). */
export const cellRef = (row, col) => `${colName(col)}${row + 1}`
/** Referencia absoluta, para gráficos y fórmulas. */
export const absRef = (row, col) => `$${colName(col)}$${row + 1}`

/** Fecha ISO (AAAA-MM-DD) → número de serie de Excel. */
export function excelDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  if (!match) return null
  const utc = Date.UTC(+match[1], +match[2] - 1, +match[3])
  return Math.round(utc / 86400000) + 25569
}

/** Hoja de cálculo en memoria. */
export function createSheet(name) {
  return {
    name,
    cells: new Map(),
    heights: new Map(),
    widths: [],
    merges: [],
    freezeRows: 0,
    autoFilter: null,
    printTitleRows: null,
    images: [],
    charts: [],
    tabColor: null,
    landscape: false,
    /** Escala de impresión fija (%); si no se indica, se ajusta al ancho. */
    printScale: null,
    /** Centra el contenido en la página al imprimir. */
    printCentered: false,
    /** Filas (base 0) que empiezan página nueva al imprimir. */
    rowBreaks: [],
  }
}

/**
 * Escribe una celda. `cell` puede ser un texto, un número o
 * { value, style, formula }. Las fórmulas llevan su valor calculado para los
 * visores que no recalculan.
 */
export function setCell(sheet, row, col, cell) {
  const value =
    cell !== null && typeof cell === 'object' ? cell : { value: cell }
  sheet.cells.set(`${row}:${col}`, { row, col, ...value })
}

export function mergeCells(sheet, row1, col1, row2, col2) {
  sheet.merges.push(`${cellRef(row1, col1)}:${cellRef(row2, col2)}`)
}

/** Tabla de textos compartidos del libro (el formato que esperan todas las apps). */
function createSharedStrings() {
  const list = []
  const index = new Map()
  return {
    list,
    add(text) {
      const value = String(text)
      if (!index.has(value)) {
        index.set(value, list.length)
        list.push(value)
      }
      return index.get(value)
    },
  }
}

function cellXml(cell, shared) {
  const ref = cellRef(cell.row, cell.col)
  const style = cell.style ? ` s="${cell.style}"` : ''
  if (cell.formula) {
    const cached =
      typeof cell.value === 'number' && Number.isFinite(cell.value)
        ? `<v>${cell.value}</v>`
        : typeof cell.value === 'string'
          ? `<v>${xmlText(cell.value)}</v>`
          : ''
    const type = typeof cell.value === 'string' ? ' t="str"' : ''
    return `<c r="${ref}"${style}${type}><f>${xmlText(cell.formula)}</f>${cached}</c>`
  }
  if (typeof cell.value === 'number' && Number.isFinite(cell.value))
    return `<c r="${ref}"${style}><v>${cell.value}</v></c>`
  if (cell.value === null || cell.value === undefined || cell.value === '')
    return `<c r="${ref}"${style}/>`
  return `<c r="${ref}"${style} t="s"><v>${shared.add(cell.value)}</v></c>`
}

function sheetXml(sheet, index, hasDrawing, shared) {
  const byRow = new Map()
  let maxRow = 0
  let maxCol = 0
  for (const cell of sheet.cells.values()) {
    if (!byRow.has(cell.row)) byRow.set(cell.row, [])
    byRow.get(cell.row).push(cell)
    maxRow = Math.max(maxRow, cell.row)
    maxCol = Math.max(maxCol, cell.col)
  }
  for (const row of sheet.heights.keys()) maxRow = Math.max(maxRow, row)
  const rows = [...new Set([...byRow.keys(), ...sheet.heights.keys()])].sort(
    (a, b) => a - b,
  )
  const rowsXml = rows
    .map((row) => {
      const cells = (byRow.get(row) || []).sort((a, b) => a.col - b.col)
      const height = sheet.heights.get(row)
      const ht = height ? ` ht="${height}" customHeight="1"` : ''
      return `<row r="${row + 1}"${ht}>${cells.map((cell) => cellXml(cell, shared)).join('')}</row>`
    })
    .join('')

  const cols = sheet.widths
    .map((width, col) =>
      width
        ? `<col min="${col + 1}" max="${col + 1}" width="${width}" customWidth="1"/>`
        : '',
    )
    .join('')
  const pane = sheet.freezeRows
    ? `<pane ySplit="${sheet.freezeRows}" topLeftCell="A${sheet.freezeRows + 1}" activePane="bottomLeft" state="frozen"/>`
    : ''
  const fit = sheet.printScale ? '' : '<pageSetUpPr fitToPage="1"/>'
  const tab = sheet.tabColor
    ? `<sheetPr><tabColor rgb="FF${sheet.tabColor}"/>${fit}</sheetPr>`
    : `<sheetPr>${fit}</sheetPr>`
  const merges = sheet.merges.length
    ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    : ''
  const filter = sheet.autoFilter
    ? `<autoFilter ref="${sheet.autoFilter}"/>`
    : ''
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    tab +
    `<dimension ref="A1:${cellRef(maxRow, maxCol)}"/>` +
    `<sheetViews><sheetView workbookViewId="0" showGridLines="0"${index === 0 ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews>` +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    (cols ? `<cols>${cols}</cols>` : '') +
    `<sheetData>${rowsXml}</sheetData>` +
    filter +
    merges +
    (sheet.printCentered ? '<printOptions horizontalCentered="1"/>' : '') +
    '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.7" header="0.3" footer="0.3"/>' +
    `<pageSetup paperSize="9" orientation="${sheet.landscape ? 'landscape' : 'portrait'}"${sheet.printScale ? ` scale="${sheet.printScale}"` : ' fitToWidth="1" fitToHeight="0"'}/>` +
    '<headerFooter><oddFooter>&amp;L&amp;8Finanzas · Informe financiero&amp;R&amp;8Página &amp;P de &amp;N</oddFooter></headerFooter>' +
    (sheet.rowBreaks.length
      ? `<rowBreaks count="${sheet.rowBreaks.length}" manualBreakCount="${sheet.rowBreaks.length}">` +
        sheet.rowBreaks
          .map((r) => `<brk id="${r}" max="16383" man="1"/>`)
          .join('') +
        '</rowBreaks>'
      : '') +
    (hasDrawing ? '<drawing r:id="rId1"/>' : '') +
    '</worksheet>'
  )
}

const EMU_PER_PX = 9525

function anchorXml({ col, row, colOffPx = 0, rowOffPx = 0 }) {
  return `<xdr:col>${col}</xdr:col><xdr:colOff>${Math.round(colOffPx * EMU_PER_PX)}</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>${Math.round(rowOffPx * EMU_PER_PX)}</xdr:rowOff>`
}

function drawingXml(sheet, firstChartRel) {
  let id = 2
  const parts = []
  sheet.images.forEach((image, index) => {
    parts.push(
      `<xdr:oneCellAnchor><xdr:from>${anchorXml(image.at)}</xdr:from>` +
        `<xdr:ext cx="${image.widthPx * EMU_PER_PX}" cy="${image.heightPx * EMU_PER_PX}"/>` +
        `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id++}" name="${xmlText(image.name)}" descr="${xmlText(image.description || image.name)}"/>` +
        '<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
        `<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId${index + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
        `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${image.widthPx * EMU_PER_PX}" cy="${image.heightPx * EMU_PER_PX}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>` +
        '</xdr:pic><xdr:clientData/></xdr:oneCellAnchor>',
    )
  })
  sheet.charts.forEach((chart, index) => {
    parts.push(
      `<xdr:twoCellAnchor editAs="oneCell"><xdr:from>${anchorXml(chart.from)}</xdr:from><xdr:to>${anchorXml(chart.to)}</xdr:to>` +
        `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id++}" name="${xmlText(chart.title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>` +
        '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">' +
        `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${firstChartRel + index}"/>` +
        '</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>',
    )
  })
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    parts.join('') +
    '</xdr:wsDr>'
  )
}

// ——— Gráficos ———

const runProps = (size, { bold = false, color = '334155' } = {}) =>
  `<a:defRPr sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:defRPr>`

const textProps = (size, options) =>
  `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr>${runProps(size, options)}</a:pPr><a:endParaRPr lang="es-ES"/></a:p></c:txPr>`

function chartTitle(text) {
  return (
    '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/>' +
    `<a:p><a:pPr>${runProps(1200, { bold: true, color: '0F172A' })}</a:pPr>` +
    `<a:r><a:rPr lang="es-ES" sz="1200" b="1"><a:solidFill><a:srgbClr val="0F172A"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${xmlText(text)}</a:t></a:r></a:p>` +
    '</c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>'
  )
}

function strRef(ref, labels) {
  return (
    `<c:strRef><c:f>${xmlText(ref)}</c:f><c:strCache><c:ptCount val="${labels.length}"/>` +
    labels
      .map((label, i) => `<c:pt idx="${i}"><c:v>${xmlText(label)}</c:v></c:pt>`)
      .join('') +
    '</c:strCache></c:strRef>'
  )
}

function numRef(ref, values) {
  return (
    `<c:numRef><c:f>${xmlText(ref)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>` +
    values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('') +
    '</c:numCache></c:numRef>'
  )
}

const fill = (color) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`

function dataLabels({
  percent = false,
  value = false,
  size = 900,
  color,
  hidden = [],
}) {
  return (
    '<c:dLbls>' +
    hidden
      .map((idx) => `<c:dLbl><c:idx val="${idx}"/><c:delete val="1"/></c:dLbl>`)
      .join('') +
    (percent
      ? '<c:numFmt formatCode="0%" sourceLinked="0"/>'
      : '<c:numFmt formatCode="#,##0 &quot;€&quot;" sourceLinked="0"/>') +
    '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>' +
    textProps(size, { bold: true, color }) +
    `<c:showLegendKey val="0"/><c:showVal val="${value ? 1 : 0}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${percent ? 1 : 0}"/><c:showBubbleSize val="0"/>` +
    '</c:dLbls>'
  )
}

const chartFrame = (body, legend) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
  '<c:roundedCorners val="0"/><c:chart>' +
  body +
  (legend
    ? `<c:legend><c:legendPos val="${legend}"/><c:overlay val="0"/>${textProps(900, { color: '334155' })}</c:legend>`
    : '') +
  '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
  `<c:spPr>${fill('FFFFFF')}<a:ln w="9525">${fill('E2E8F0')}</a:ln></c:spPr>` +
  textProps(900, { color: '334155' }) +
  '</c:chartSpace>'

/** Índices de las porciones demasiado pequeñas para llevar etiqueta (< 4 %). */
function smallSlices(values) {
  const total = values.reduce((sum, v) => sum + Math.max(0, Number(v) || 0), 0)
  if (!total) return []
  return values.flatMap((v, i) => ((Number(v) || 0) / total < 0.04 ? [i] : []))
}

function doughnutChartXml(chart) {
  const points = chart.labels
    .map(
      (_, i) =>
        `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/><c:spPr>${fill(chart.colors[i % chart.colors.length])}<a:ln w="19050">${fill('FFFFFF')}</a:ln></c:spPr></c:dPt>`,
    )
    .join('')
  const body =
    chartTitle(chart.title) +
    '<c:plotArea><c:layout/><c:doughnutChart><c:varyColors val="1"/>' +
    `<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>${xmlText(chart.seriesName)}</c:v></c:tx>` +
    points +
    dataLabels({
      percent: true,
      color: 'FFFFFF',
      hidden: smallSlices(chart.values),
    }) +
    `<c:cat>${strRef(chart.labelsRef, chart.labels)}</c:cat>` +
    `<c:val>${numRef(chart.valuesRef, chart.values)}</c:val></c:ser>` +
    '<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>' +
    '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>'
  return chartFrame(body, chart.legend || 'r')
}

function columnChartXml(chart) {
  const series = chart.series
    .map(
      (serie, i) =>
        `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx>${strRef(serie.nameRef, [serie.name])}</c:tx>` +
        `<c:spPr>${fill(serie.color)}</c:spPr><c:invertIfNegative val="0"/>` +
        `<c:cat>${strRef(chart.labelsRef, chart.labels)}</c:cat>` +
        `<c:val>${numRef(serie.valuesRef, serie.values)}</c:val></c:ser>`,
    )
    .join('')
  const axisLine = `<c:spPr><a:ln w="9525">${fill('CBD5E1')}</a:ln></c:spPr>`
  const body =
    chartTitle(chart.title) +
    '<c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>' +
    series +
    '<c:gapWidth val="70"/><c:overlap val="-5"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>' +
    '<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>' +
    '<c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>' +
    axisLine +
    textProps(900, { color: '475569' }) +
    '<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
    '<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/><c:min val="0"/></c:scaling><c:delete val="0"/><c:axPos val="l"/>' +
    `<c:majorGridlines><c:spPr><a:ln w="6350">${fill('E2E8F0')}</a:ln></c:spPr></c:majorGridlines>` +
    '<c:numFmt formatCode="#,##0 &quot;€&quot;" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' +
    '<c:spPr><a:ln><a:noFill/></a:ln></c:spPr>' +
    textProps(900, { color: '475569' }) +
    '<c:crossAx val="5001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>' +
    '<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>'
  return chartFrame(body, chart.series.length > 1 ? 'b' : null)
}

// ——— Libro ———

/**
 * Construye el .xlsx.
 * @param {{ sheets: any[], styles: string, title?: string, definedNames?: string[] }} book
 * @returns {Uint8Array}
 */
export function buildWorkbook({
  sheets,
  styles,
  title = '',
  definedNames = [],
}) {
  const files = []
  const overrides = []
  let imageCount = 0
  let chartCount = 0
  let drawingCount = 0
  const shared = createSharedStrings()

  sheets.forEach((sheet, index) => {
    const sheetNo = index + 1
    const hasDrawing = sheet.images.length > 0 || sheet.charts.length > 0
    files.push({
      name: `xl/worksheets/sheet${sheetNo}.xml`,
      data: sheetXml(sheet, index, hasDrawing, shared),
    })
    overrides.push([
      `/xl/worksheets/sheet${sheetNo}.xml`,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml',
    ])
    if (!hasDrawing) return
    drawingCount += 1
    const drawingNo = drawingCount
    files.push({
      name: `xl/worksheets/_rels/sheet${sheetNo}.xml.rels`,
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${drawingNo}.xml"/></Relationships>`,
    })
    const rels = []
    sheet.images.forEach((image, i) => {
      imageCount += 1
      files.push({ name: `xl/media/image${imageCount}.png`, data: image.png })
      rels.push(
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${imageCount}.png"/>`,
      )
    })
    const firstChartRel = sheet.images.length + 1
    sheet.charts.forEach((chart, i) => {
      chartCount += 1
      files.push({
        name: `xl/charts/chart${chartCount}.xml`,
        data:
          chart.type === 'doughnut'
            ? doughnutChartXml(chart)
            : columnChartXml(chart),
      })
      overrides.push([
        `/xl/charts/chart${chartCount}.xml`,
        'application/vnd.openxmlformats-officedocument.drawingml.chart+xml',
      ])
      rels.push(
        `<Relationship Id="rId${firstChartRel + i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${chartCount}.xml"/>`,
      )
    })
    files.push({
      name: `xl/drawings/drawing${drawingNo}.xml`,
      data: drawingXml(sheet, firstChartRel),
    })
    files.push({
      name: `xl/drawings/_rels/drawing${drawingNo}.xml.rels`,
      data:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        rels.join('') +
        '</Relationships>',
    })
    overrides.push([
      `/xl/drawings/drawing${drawingNo}.xml`,
      'application/vnd.openxmlformats-officedocument.drawing+xml',
    ])
  })

  const sheetEntries = sheets
    .map(
      (sheet, i) =>
        `<sheet name="${xmlText(sheet.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join('')
  const names = [...definedNames]
  sheets.forEach((sheet, i) => {
    if (sheet.autoFilter)
      names.push(
        `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xmlText(sheet.name)}'!${sheet.autoFilter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>`,
      )
    if (sheet.printTitleRows)
      names.push(
        `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xmlText(sheet.name)}'!$${sheet.printTitleRows[0]}:$${sheet.printTitleRows[1]}</definedName>`,
      )
  })
  files.push({
    name: 'xl/workbook.xml',
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<bookViews><workbookView activeTab="0"/></bookViews>' +
      `<sheets>${sheetEntries}</sheets>` +
      (names.length ? `<definedNames>${names.join('')}</definedNames>` : '') +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
  })
  files.push({
    name: 'xl/_rels/workbook.xml.rels',
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join('') +
      `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `<Relationship Id="rId${sheets.length + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
      '</Relationships>',
  })
  files.push({ name: 'xl/styles.xml', data: styles })
  files.push({
    name: 'xl/sharedStrings.xml',
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${shared.list.length}" uniqueCount="${shared.list.length}">` +
      shared.list
        .map((text) => `<si><t xml:space="preserve">${xmlText(text)}</t></si>`)
        .join('') +
      '</sst>',
  })
  files.push({
    name: 'docProps/core.xml',
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      `<dc:title>${xmlText(title)}</dc:title><dc:creator>Finanzas</dc:creator><dc:language>es-ES</dc:language>` +
      '</cp:coreProperties>',
  })
  files.push({
    name: 'docProps/app.xml',
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Finanzas</Application></Properties>',
  })
  files.push({
    name: '_rels/.rels',
    data:
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>',
  })
  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Default Extension="png" ContentType="image/png"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    overrides
      .map(
        ([part, type]) =>
          `<Override PartName="${part}" ContentType="${type}"/>`,
      )
      .join('') +
    '</Types>'
  return zipStore([
    { name: '[Content_Types].xml', data: contentTypes },
    ...files,
  ])
}
