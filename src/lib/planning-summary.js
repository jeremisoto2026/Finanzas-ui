import { sumMoney, sumMonthlyEquivalent } from './finance-core.js'
import { PAID_BEFORE_TRACKING_NOTE } from './installment-plan-draft.js'

/**
 * Computes the summary metrics shown by the financial planning screen.
 *
 * @param {{
 *   pagosFijos?: Array<Record<string, any>>,
 *   comprasCuotas?: Array<Record<string, any>>,
 *   presupuestos?: Array<Record<string, any>>,
 *   today?: Date,
 * }} options
 */
export function calculatePlanningSummary({
  pagosFijos = [],
  comprasCuotas = [],
  presupuestos = [],
  today = new Date(),
}) {
  const totalPagosMensuales = sumMonthlyEquivalent(
    pagosFijos.filter((pago) => pago.activo),
    (pago) => pago.monto,
    (pago) => pago.frecuencia || 'mensual',
  )

  const totalCuotasActivas = comprasCuotas.filter(
    (compra) => compra.activo,
  ).length
  const todasLasCuotas = comprasCuotas.flatMap((compra) =>
    (compra.historialCuotas || []).map((cuota) => ({
      ...cuota,
      concepto: compra.concepto,
    })),
  )
  const cuotasPendientes = todasLasCuotas.filter((cuota) => !cuota.pagada)
  const totalCuotasPendientes = sumMoney(
    cuotasPendientes,
    (cuota) => cuota.monto || 0,
  )
  const totalCuotasPagadas = todasLasCuotas.filter(
    (cuota) => cuota.pagada,
  ).length
  const cuotasPagadasSinMovimiento = todasLasCuotas.filter(
    (cuota) =>
      cuota.pagada &&
      !cuota.transactionId &&
      cuota.notas !== PAID_BEFORE_TRACKING_NOTE,
  ).length
  const totalCuotasTotales = todasLasCuotas.length
  const porcentajeCuotasPagadas =
    totalCuotasTotales > 0 ? (totalCuotasPagadas / totalCuotasTotales) * 100 : 0

  const fechaProximoMes = new Date(today.getFullYear(), today.getMonth() + 1, 1)
  const mesProximo =
    fechaProximoMes.getFullYear() +
    '-' +
    String(fechaProximoMes.getMonth() + 1).padStart(2, '0')
  const mesProximoTexto = fechaProximoMes.toLocaleDateString('es-ES', {
    month: 'long',
    year: 'numeric',
  })
  const totalCuotasProximoMes = sumMoney(
    cuotasPendientes.filter(
      (cuota) => String(cuota.fecha || '').slice(0, 7) === mesProximo,
    ),
    (cuota) => cuota.monto || 0,
  )
  const totalPresupuestoMesProximo = sumMoney(
    presupuestos.filter((item) => item.month === mesProximo),
    (item) => item.amount || 0,
  )

  return {
    totalPagosMensuales,
    totalCuotasActivas,
    todasLasCuotas,
    cuotasPendientes,
    totalCuotasPendientes,
    totalCuotasPagadas,
    cuotasPagadasSinMovimiento,
    totalCuotasTotales,
    porcentajeCuotasPagadas,
    mesProximo,
    mesProximoTexto,
    totalCuotasProximoMes,
    totalPresupuestoMesProximo,
  }
}
