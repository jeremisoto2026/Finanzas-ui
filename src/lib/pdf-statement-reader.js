// Extrae el texto de un PDF en el dispositivo con pdf.js y lo convierte en
// movimientos. Se carga solo cuando el usuario elige un PDF.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { groupTextItemsIntoLines, readPdfStatementLines } from './pdf-statement'

GlobalWorkerOptions.workerSrc = workerUrl

const MAX_PAGES = 60

export async function readPdfStatement(arrayBuffer) {
  let pdf
  try {
    pdf = await getDocument({
      data: new Uint8Array(arrayBuffer),
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: false,
    }).promise
  } catch (error) {
    if (error?.name === 'PasswordException') {
      return {
        ok: false,
        error:
          'Este PDF está protegido con contraseña. Descárgalo de nuevo sin contraseña desde tu banco o usa el formato CSV.',
        rows: [],
      }
    }
    return {
      ok: false,
      error:
        'No se pudo abrir el PDF. Comprueba que el archivo no está dañado.',
      rows: [],
    }
  }

  try {
    if (pdf.numPages > MAX_PAGES) {
      return {
        ok: false,
        error: `El PDF tiene ${pdf.numPages} páginas. Importa como máximo ${MAX_PAGES} páginas de una vez (por ejemplo, un extracto por meses).`,
        rows: [],
      }
    }
    const pages = []
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      pages.push(content.items)
      page.cleanup()
    }
    return readPdfStatementLines(groupTextItemsIntoLines(pages))
  } finally {
    void pdf.destroy()
  }
}
