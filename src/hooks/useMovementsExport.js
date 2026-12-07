import { useCallback, useState } from 'react'
import { downloadAccountExport } from '@/lib/account-export-download'
import {
  buildMovementsCsv,
  movementsFileName,
} from '@/lib/movements-csv-export'

/**
 * Exporta el listado visible de gastos o ingresos a CSV. En Android se guarda en
 * Descargas/Finanzas mediante el plugin nativo; en la web se descarga el archivo.
 */
export function useMovementsExport(kind) {
  const [exporting, setExporting] = useState(false)
  const [exportStatus, setExportStatus] = useState(null)

  const exportMovements = useCallback(
    async (rows, range) => {
      if (exporting || !rows.length) return
      setExporting(true)
      setExportStatus(null)
      try {
        const result = await downloadAccountExport(
          buildMovementsCsv(rows, kind),
          movementsFileName(kind, range),
          'text/csv;charset=utf-8',
        )
        const count = `${rows.length} ${rows.length === 1 ? 'movimiento' : 'movimientos'}`
        setExportStatus({
          type: 'success',
          message: result.native
            ? `${count} guardados en Descargas/Finanzas (${result.fileName}).`
            : `${count} exportados: ${result.fileName}.`,
        })
      } catch (error) {
        setExportStatus({
          type: 'error',
          message: error?.message || 'No se pudo exportar el listado.',
        })
      } finally {
        setExporting(false)
      }
    },
    [exporting, kind],
  )

  const clearExportStatus = useCallback(() => setExportStatus(null), [])

  return { exporting, exportStatus, exportMovements, clearExportStatus }
}
