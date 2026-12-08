import test from 'node:test'
import assert from 'node:assert/strict'
import {
  absRef,
  cellRef,
  colName,
  crc32,
  excelDate,
  xmlText,
  zipStore,
} from '../src/lib/xlsx-writer.js'
import {
  XLSX_MIME,
  buildFinanceReportXlsx,
  financeReportFileName,
  pageBreaks,
  reportPeriods,
} from '../src/lib/finance-report-xlsx.js'

const decoder = new TextDecoder()

/** Lee un ZIP sin compresión (como los que genera zipStore) y comprueba el CRC. */
function readZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const files = new Map()
  let offset = 0
  while (view.getUint32(offset, true) === 0x04034b50) {
    const method = view.getUint16(offset + 8, true)
    const crc = view.getUint32(offset + 14, true)
    const size = view.getUint32(offset + 18, true)
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    const name = decoder.decode(
      bytes.subarray(offset + 30, offset + 30 + nameLength),
    )
    const start = offset + 30 + nameLength + extraLength
    const data = bytes.subarray(start, start + size)
    assert.equal(method, 0, `${name} debe ir sin comprimir`)
    assert.equal(crc32(data), crc, `CRC de ${name}`)
    files.set(name, decoder.decode(data))
    offset = start + size
  }
  assert.ok(files.size > 0, 'el ZIP tiene archivos')
  return files
}

/** XML de una hoja con los textos compartidos ya puestos en sus celdas. */
function sheetText(files, number) {
  const strings = [
    ...files
      .get('xl/sharedStrings.xml')
      .matchAll(/<si><t xml:space="preserve">(.*?)<\/t><\/si>/g),
  ].map((match) => match[1])
  return files
    .get(`xl/worksheets/sheet${number}.xml`)
    .replace(
      / t="s"><v>(\d+)<\/v>/g,
      (_, index) => ` t="str"><v>${strings[Number(index)]}</v>`,
    )
}

// Datos inventados.
const expenses = [
  {
    fecha: '2026-03-02',
    concepto: 'Supermercado',
    categoria: 'Alimentación',
    cuenta: 'Banco A',
    metodo: 'Tarjeta',
    monto: 54.3,
  },
  {
    fecha: '2026-03-02T09:00:00Z',
    concepto: 'Café',
    categoria: 'Restaurantes',
    cuenta: 'Banco A',
    metodo: 'Tarjeta',
    monto: '2.10',
  },
  {
    fecha: '2026-03-15',
    concepto: 'Alquiler',
    categoria: 'Vivienda',
    cuenta: 'Banco B',
    metodo: 'Transferencia',
    monto: 700,
  },
  {
    fecha: '2026-03-20',
    concepto: '',
    categoria: '',
    cuenta: '',
    metodo: '',
    monto: -5,
  },
  {
    fecha: 'sin fecha',
    concepto: 'Ignorado',
    categoria: 'X',
    cuenta: 'Y',
    metodo: '',
    monto: 1,
  },
]
const incomes = [
  {
    fecha: '2026-03-01',
    concepto: 'Nómina',
    categoria: 'Nómina',
    cuenta: 'Banco A',
    metodo: 'Transferencia',
    monto: 1500,
  },
  {
    fecha: '2026-03-18',
    concepto: 'Venta <usado> & "otro"',
    categoria: 'Otros ingresos',
    cuenta: 'Banco B',
    metodo: 'Bizum',
    monto: 40,
  },
]
const range = { start: '2026-03-01', end: '2026-03-31' }
const logoPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

test('utilidades del escritor XLSX', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926)
  assert.equal(colName(0), 'A')
  assert.equal(colName(25), 'Z')
  assert.equal(colName(26), 'AA')
  assert.equal(colName(27), 'AB')
  assert.equal(cellRef(0, 0), 'A1')
  assert.equal(absRef(4, 2), '$C$5')
  assert.equal(excelDate('2026-03-01'), 46082)
  assert.equal(excelDate('1900-01-01T10:00:00Z'), 2)
  assert.equal(excelDate('no es fecha'), null)
  assert.equal(xmlText('a < b & "c"'), 'a &lt; b &amp; &quot;c&quot;')
  const zip = readZip(zipStore([{ name: 'hola.txt', data: 'ñandú' }]))
  assert.equal(zip.get('hola.txt'), 'ñandú')
})

test('los tramos son semanas hasta dos meses y meses si el periodo es más largo', () => {
  const weeks = reportPeriods('2026-03-01', '2026-03-31')
  assert.equal(weeks.unit, 'semana')
  assert.equal(weeks.periods.length, 5)
  assert.deepEqual(weeks.periods[0], {
    from: '2026-03-01',
    to: '2026-03-07',
    label: '1–7 mar',
  })
  assert.equal(weeks.periods.at(-1).to, '2026-03-31')
  const crossing = reportPeriods('2026-03-28', '2026-04-05')
  assert.equal(crossing.periods[0].label, '28 mar – 3 abr')
  const months = reportPeriods('2026-01-15', '2026-12-31')
  assert.equal(months.unit, 'mes')
  assert.equal(months.periods.length, 12)
  assert.deepEqual(months.periods[0], {
    from: '2026-01-15',
    to: '2026-01-31',
    label: 'ene 2026',
  })
  assert.equal(months.periods.at(-1).to, '2026-12-31')
})

test('el informe de gastos e ingresos tiene resumen con gráficos y hojas de detalle', () => {
  const bytes = buildFinanceReportXlsx({
    kind: 'both',
    expenses,
    incomes,
    range,
    logoPng,
    today: '2026-04-02',
  })
  assert.ok(bytes instanceof Uint8Array)
  const files = readZip(bytes)
  for (const name of [
    '[Content_Types].xml',
    'xl/workbook.xml',
    'xl/styles.xml',
    'xl/sharedStrings.xml',
    'xl/worksheets/sheet1.xml',
    'xl/worksheets/sheet2.xml',
    'xl/worksheets/sheet3.xml',
    'xl/drawings/drawing1.xml',
    'xl/charts/chart1.xml',
    'xl/charts/chart2.xml',
    'xl/charts/chart3.xml',
    'xl/media/image1.png',
  ])
    assert.ok(files.has(name), `falta ${name}`)

  const workbook = files.get('xl/workbook.xml')
  assert.match(workbook, /name="Resumen"/)
  assert.match(workbook, /name="Gastos"/)
  assert.match(workbook, /name="Ingresos"/)
  assert.match(workbook, /_xlnm\._FilterDatabase/)

  assert.match(files.get('[Content_Types].xml'), /sharedStrings\+xml/)
  assert.match(files.get('xl/_rels/workbook.xml.rels'), /sharedStrings\.xml/)

  const summary = sheetText(files, 1)
  assert.match(summary, /Informe de gastos e ingresos/)
  assert.match(summary, /Del 1 de marzo de 2026 al 31 de marzo de 2026/)
  assert.match(summary, /Generado el 2 de abril de 2026/)
  assert.match(summary, /SUMPRODUCT/)
  // Pensado para el móvil: cuatro columnas estrechas y gráficos debajo.
  assert.match(summary, /<cols>(<col [^>]*\/>){4}<\/cols>/)
  assert.match(summary, /<rowBreaks count="\d+"/)
  assert.match(summary, /orientation="portrait" scale="110"/)
  assert.match(summary, /horizontalCentered="1"/)
  // El título ocupa su propia fila a todo el ancho; el logotipo va encima.
  assert.match(summary, /<mergeCell ref="A2:D2"\/>/)
  const drawing = files.get('xl/drawings/drawing1.xml')
  assert.match(
    drawing,
    /<xdr:oneCellAnchor><xdr:from><xdr:col>0<\/xdr:col><xdr:colOff>\d+<\/xdr:colOff><xdr:row>0<\/xdr:row>/,
  )
  assert.doesNotMatch(drawing, /<xdr:to><xdr:col>(?:[5-9]|1\d)<\/xdr:col>/)

  const gastos = sheetText(files, 2)
  assert.match(gastos, /SUBTOTAL\(109,C5:C8\)/)
  // En el detalle, el importe va justo después del concepto.
  assert.match(
    gastos,
    /<c r="A4"[^>]*><v>Fecha<\/v><\/c><c r="B4"[^>]*><v>Concepto<\/v><\/c><c r="C4"[^>]*><v>Importe<\/v>/,
  )
  assert.match(gastos, /autoFilter/)
  assert.match(gastos, /Sin categoría/)
  assert.doesNotMatch(gastos, /Ignorado/)
  const ingresos = sheetText(files, 3)
  assert.match(ingresos, /Venta &lt;usado&gt; &amp; &quot;otro&quot;/)

  const doughnut = files.get('xl/charts/chart1.xml')
  assert.match(doughnut, /doughnutChart/)
  // Las porciones pequeñas (< 4 %) no llevan etiqueta para que no se pisen.
  assert.match(doughnut, /<c:dLbl><c:idx val="\d+"\/><c:delete val="1"\/>/)
  // Orden: reparto de gastos, reparto de ingresos y evolución.
  assert.match(files.get('xl/charts/chart2.xml'), /doughnutChart/)
  const columns = files.get('xl/charts/chart3.xml')
  assert.match(columns, /barChart/)
  assert.match(columns, /<c:min val="0"\/>/)
})

test('el informe de un solo tipo no incluye la otra hoja', () => {
  const files = readZip(
    buildFinanceReportXlsx({
      kind: 'income',
      expenses,
      incomes,
      range,
      today: '2026-04-02',
    }),
  )
  assert.ok(files.has('xl/worksheets/sheet2.xml'))
  assert.ok(!files.has('xl/worksheets/sheet3.xml'))
  assert.ok(!files.has('xl/media/image1.png'))
  const workbook = files.get('xl/workbook.xml')
  assert.match(workbook, /name="Ingresos"/)
  assert.doesNotMatch(workbook, /name="Gastos"/)
  const summary = sheetText(files, 1)
  assert.match(summary, /Informe de ingresos/)
  assert.match(summary, /Media por movimiento/)

  const expenseOnly = readZip(
    buildFinanceReportXlsx({
      kind: 'expense',
      expenses,
      incomes: [],
      today: '2026-04-02',
    }),
  )
  assert.match(sheetText(expenseOnly, 1), /Informe de gastos/)
})

test('los saltos de página no parten ningún bloque que quepa en una página', () => {
  const heights = new Map([
    [0, 300],
    [1, 200],
    [2, 200],
    [3, 100],
    [4, 700],
    [5, 50],
  ])
  const blocks = [
    { start: 0, end: 0 },
    { start: 1, end: 2 },
    { start: 4, end: 5 },
  ]
  // El bloque 1–2 no cabe tras la fila 0 y empieza página. El bloque 4–5 es
  // más alto que una página: se parte por donde haga falta.
  assert.deepEqual(pageBreaks(heights, blocks, 5, 600), [1, 4, 5])
  assert.deepEqual(pageBreaks(new Map(), [], 3, 600), [])
})

test('nombre y tipo del archivo del informe', () => {
  assert.equal(
    XLSX_MIME,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  )
  assert.equal(
    financeReportFileName('both', range),
    'finanzas_informe_gastos-e-ingresos_2026-03-01_2026-03-31.xlsx',
  )
  assert.equal(
    financeReportFileName('expense', {
      start: '2026-03-05',
      end: '2026-03-05',
    }),
    'finanzas_informe_gastos_2026-03-05.xlsx',
  )
  assert.equal(
    financeReportFileName('income'),
    'finanzas_informe_ingresos.xlsx',
  )
})
