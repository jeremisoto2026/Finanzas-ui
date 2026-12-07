import {
  addInstallmentDate,
  distributeInstallmentAmounts,
} from './finance-core.js'

/**
 * Valida el formulario de compra a cuotas y calcula su calendario.
 * Devuelve `{ error }` con el mensaje para el usuario, o los datos para guardar.
 * Las cuotas ya pagadas o vinculadas a un movimiento no pueden cambiar.
 */
export function buildInstallmentPlanDraft(
  form,
  { planActual = null, editing = Boolean(planActual) } = {},
) {
  if (!form.concepto.trim() || !String(form.montoTotal).trim()) {
    return { error: 'Completa el concepto y el importe total.' }
  }

  const cuotasTotales = Number.parseInt(form.cuotasTotales, 10)
  const cuotasPagadas = Number.parseInt(form.cuotasPagadas || '0', 10)
  const montoTotal = Number(form.montoTotal)
  if (
    !Number.isInteger(cuotasTotales) ||
    cuotasTotales < 1 ||
    !Number.isFinite(montoTotal) ||
    montoTotal <= 0
  ) {
    return {
      error: 'Indica un importe mayor que cero y un número de cuotas válido.',
    }
  }
  if (
    !Number.isInteger(cuotasPagadas) ||
    cuotasPagadas < 0 ||
    cuotasPagadas > cuotasTotales
  ) {
    return {
      error:
        'El número de cuotas pagadas debe estar entre cero y el total de cuotas.',
    }
  }
  const tieneCuotasPagadas = Boolean(
    planActual?.historialCuotas?.some(
      (cuota) => cuota.pagada || cuota.transactionId,
    ),
  )
  if (cuotasPagadas > 0 && !editing) {
    return {
      error:
        'Crea el plan con cero cuotas pagadas y registra cada cargo desde el calendario para elegir la cuenta y mantener el saldo correcto.',
    }
  }

  try {
    const importesCuotas = distributeInstallmentAmounts(
      montoTotal,
      cuotasTotales,
      form.montoPrimeraCuota || null,
      form.montoUltimaCuota || null,
    )
    const historialCuotas = importesCuotas.map((monto, index) => {
      const fecha = addInstallmentDate(
        form.fechaInicio,
        form.frecuenciaPago,
        index,
      )
      const existing = planActual?.historialCuotas?.find(
        (cuota) => cuota.numero === index + 1,
      )
      if (existing?.transactionId || existing?.pagada) {
        if (
          Number(existing.monto) !== Number(monto) ||
          existing.fecha !== fecha
        ) {
          throw new Error(
            'No puedes cambiar el importe o la fecha de una cuota ya pagada o vinculada a un movimiento bancario.',
          )
        }
        return existing
      }
      return { numero: index + 1, monto, pagada: false, fecha }
    })
    if (
      tieneCuotasPagadas &&
      (historialCuotas.length !== planActual.historialCuotas.length ||
        historialCuotas.some(
          (cuota, index) =>
            cuota.numero !== planActual.historialCuotas[index]?.numero,
        ))
    ) {
      throw new Error(
        'No puedes cambiar el número de cuotas de un plan que ya tiene pagos registrados.',
      )
    }
    return { montoTotal, cuotasTotales, historialCuotas }
  } catch (err) {
    return {
      error: err.message || 'No se pudo calcular el calendario de cuotas.',
    }
  }
}
