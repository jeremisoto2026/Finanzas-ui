import { useCallback, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getGastos, getIngresos } from '@/lib/api'
import { downloadAccountExport } from '@/lib/account-export-download'
import { inRange } from '@/lib/expense-periods'
import { transactionQueryKeys } from '@/lib/transaction-queries'
import {
  buildMovementsCsv,
  movementsFileName,
} from '@/lib/movements-csv-export'

const OTHER_KIND = {
  expense: {
    queryKey: transactionQueryKeys.incomes,
    queryFn: ({ signal }) => getIngresos({ signal }),
  },
  income: {
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  },
}

/** Logotipo para la cabecera del informe; si no se puede leer, el informe sale sin él. */
async function loadLogo() {
  try {
    const response = await fetch('/pwa-icon-192.png')
    if (!response.ok) return null
    return new Uint8Array(await response.arrayBuffer())
  } catch {
    return null
  }
}

function countLabel(count) {
  return `${count} ${count === 1 ? 'movimiento' : 'movimientos'}`
}

/**
 * Exporta el listado visible de gastos o ingresos. Por defecto genera el
 * informe de Excel (resumen con gráficos y hojas de detalle); también puede
 * incluir los movimientos del otro tipo del mismo periodo o sacar un CSV.
 * En Android se guarda en Descargas/Finanzas mediante el plugin nativo; en la
 * web se descarga el archivo.
 *
 * @param {'expense' | 'income'} kind
 */
export function useMovementsExport(kind) {
  const queryClient = useQueryClient()
  const [exporting, setExporting] = useState(false)
  const [exportStatus, setExportStatus] = useState(null)

  const exportMovements = useCallback(
    /**
     * @param {any[]} rows movimientos visibles
     * @param {{ start: string, end: string }} range periodo
     * @param {'xlsx' | 'both' | 'csv'} [format]
     */
    async (rows, range, format = 'xlsx') => {
      if (exporting || !rows.length) return
      setExporting(true)
      setExportStatus(null)
      try {
        let result
        let count = rows.length
        if (format === 'csv') {
          result = await downloadAccountExport(
            buildMovementsCsv(rows, kind),
            movementsFileName(kind, range),
            'text/csv;charset=utf-8',
          )
        } else {
          let others = []
          if (format === 'both') {
            const all = await queryClient.fetchQuery({
              ...OTHER_KIND[kind],
              staleTime: 60_000,
            })
            others = (Array.isArray(all) ? all : []).filter((row) =>
              inRange(row.fecha, range),
            )
            count += others.length
          }
          const [report, logoPng] = await Promise.all([
            import('@/lib/finance-report-xlsx'),
            loadLogo(),
          ])
          const reportKind = format === 'both' ? 'both' : kind
          const bytes = report.buildFinanceReportXlsx({
            kind: reportKind,
            expenses: kind === 'expense' ? rows : others,
            incomes: kind === 'income' ? rows : others,
            range,
            logoPng,
            today: new Date().toLocaleDateString('sv-SE', {
              timeZone: 'Europe/Madrid',
            }),
          })
          result = await downloadAccountExport(
            bytes,
            report.financeReportFileName(reportKind, range),
            report.XLSX_MIME,
          )
        }
        const isCsv = format === 'csv'
        const what = isCsv
          ? countLabel(count)
          : `Informe con ${countLabel(count)}`
        setExportStatus({
          type: 'success',
          message: result.native
            ? `${what} ${isCsv ? 'guardados' : 'guardado'} en Descargas/Finanzas (${result.fileName}).`
            : `${what} ${isCsv ? 'exportados' : 'descargado'}: ${result.fileName}.`,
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
    [exporting, kind, queryClient],
  )

  const clearExportStatus = useCallback(() => setExportStatus(null), [])

  return { exporting, exportStatus, exportMovements, clearExportStatus }
}
