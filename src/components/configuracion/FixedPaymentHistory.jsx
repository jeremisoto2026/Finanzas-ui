import Collapsible from '@/components/ui/Collapsible'
import { useState } from 'react'
import { summarizeFixedPaymentHistory } from '@/lib/fixed-payment-amounts'

const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
})
const formatEuro = (value) => euroFormatter.format(Number(value || 0))

function formatDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''))
  if (!match) return value || ''
  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  ).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

const TONE_CLASS = {
  equal: 'text-slate-400',
  less: 'text-emerald-300',
  more: 'text-amber-300',
}

/**
 * Lo pagado en cada periodo frente a lo previsto, y los comercios que la app
 * ya reconoce como este pago fijo.
 */
export default function FixedPaymentHistory({ pago, onForgetMerchants }) {
  const [expanded, setExpanded] = useState(false)
  const summary = summarizeFixedPaymentHistory(pago.historialPagos, pago.monto)
  const merchants = Array.isArray(pago.comerciosRecordados)
    ? pago.comerciosRecordados
    : []

  const renderRow = (row) => (
    <div key={row.id} className="text-xs leading-5">
      <span className="text-emerald-400">
        Pagado {formatEuro(row.paid)} · {formatDay(row.paidOn)}
        {row.account ? ` · ${row.account}` : ''}
      </span>
      {row.difference && row.difference.tone !== 'equal' && (
        <span className={'block ' + TONE_CLASS[row.difference.tone]}>
          {row.difference.text} ({formatEuro(row.planned)}
          {row.plannedEstimated ? ' aprox.' : ''})
        </span>
      )}
    </div>
  )

  if (summary.count === 0 && merchants.length === 0) return null

  return (
    <div className="mt-2 max-w-xs space-y-1 whitespace-normal">
      {summary.rows.slice(0, 3).map(renderRow)}
      {summary.rows.length > 3 && (
        <Collapsible open={expanded} className="space-y-1">
          {summary.rows.slice(3).map(renderRow)}
        </Collapsible>
      )}

      {summary.count > 3 && (
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          className="text-xs font-medium text-sky-300 hover:text-sky-200"
          aria-expanded={expanded}
        >
          {expanded
            ? 'Ver menos'
            : `Ver los ${summary.count} pagos registrados`}
        </button>
      )}

      {summary.count > 1 && (
        <p className="text-xs leading-5 text-slate-400">
          Media pagada {formatEuro(summary.averagePaid)}
          {summary.totalDifference &&
            summary.totalDifference.tone !== 'equal' && (
              <>
                {' · En total, '}
                <span className={TONE_CLASS[summary.totalDifference.tone]}>
                  {summary.totalDifference.text}
                </span>
              </>
            )}
        </p>
      )}

      {merchants.length > 0 && (
        <div className="text-xs leading-5 text-slate-400">
          Lo reconozco al detectar: {merchants.join(', ')}
          {onForgetMerchants && (
            <button
              type="button"
              onClick={() => onForgetMerchants(pago)}
              className="ml-2 font-medium text-sky-300 hover:text-sky-200"
            >
              Olvidar
            </button>
          )}
        </div>
      )}
    </div>
  )
}
