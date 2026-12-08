import {
  addInstallmentDate,
  distributeInstallmentAmounts,
  fromCents,
  localDateInputValue,
  toCents,
} from './finance-core.js'
import { parsePositiveIncomeAmount } from './income-amount.js'

/** Máximo de cuotas que acepta un plan (30 años de cuotas mensuales). */
export const MAX_INSTALLMENTS = 360

/**
 * Nota que llevan las cuotas que ya estaban pagadas antes de registrar la
 * compra en la app. Esas cuotas no tienen movimiento a propósito: el dinero
 * salió antes, así que no deben aparecer como «pagadas sin movimiento».
 */
export const PAID_BEFORE_TRACKING_NOTE = 'Pagada antes de registrar la compra'

const isBlank = (value) =>
  value === null || value === undefined || String(value).trim() === ''

/** Importe opcional escrito por la persona: null si está vacío. */
function optionalAmount(value, label) {
  if (isBlank(value)) return { value: null }
  const parsed = parsePositiveIncomeAmount(value)
  if (parsed === null) {
    return {
      error: `${label} no es válido. Escribe un número mayor que cero, por ejemplo 49,99.`,
    }
  }
  return { value: parsed }
}

const isPreserved = (cuota) => Boolean(cuota?.pagada || cuota?.transactionId)

/**
 * Valida el formulario de compra a cuotas y calcula su calendario.
 * Devuelve `{ error }` con el mensaje para el usuario, o los datos para guardar.
 *
 * - `modoImporte: 'total'` reparte el importe total; `'cuota'` multiplica el
 *   importe de cada cuota por el número de cuotas.
 * - Al crear, `cuotasPagadas` marca como pagadas las primeras cuotas que ya
 *   vencieron, sin crear gastos (el dinero salió antes de usar la app).
 * - Al editar, las cuotas pagadas o vinculadas a un gasto se conservan tal
 *   cual y el resto del importe se reparte entre las pendientes.
 */
export function buildInstallmentPlanDraft(
  form,
  {
    planActual = null,
    editing = Boolean(planActual),
    today = localDateInputValue(),
  } = {},
) {
  if (!String(form.concepto || '').trim()) {
    return { error: 'Escribe qué has comprado en «Concepto».' }
  }

  const cuotasTotales = Number.parseInt(form.cuotasTotales, 10)
  if (
    !Number.isInteger(cuotasTotales) ||
    cuotasTotales < 1 ||
    cuotasTotales > MAX_INSTALLMENTS
  ) {
    return {
      error: `Indica un número de cuotas válido, entre 1 y ${MAX_INSTALLMENTS}.`,
    }
  }

  const modo = form.modoImporte === 'cuota' ? 'cuota' : 'total'
  const first = optionalAmount(
    form.montoPrimeraCuota,
    'El importe de la primera cuota',
  )
  if (first.error) return first
  const last = optionalAmount(
    form.montoUltimaCuota,
    'El importe de la última cuota',
  )
  if (last.error) return last
  const cashPrice = optionalAmount(form.precioContado, 'El precio al contado')
  if (cashPrice.error) return cashPrice

  let montoCuota = null
  let montoTotal = null
  if (modo === 'cuota') {
    montoCuota = parsePositiveIncomeAmount(form.montoCuota)
    if (montoCuota === null) {
      return {
        error:
          'Indica el importe de cada cuota, mayor que cero (por ejemplo 49,99).',
      }
    }
  } else {
    montoTotal = parsePositiveIncomeAmount(form.montoTotal)
    if (montoTotal === null) {
      return {
        error: 'Indica el importe total, mayor que cero (por ejemplo 599,00).',
      }
    }
  }

  const cuotasPagadas = editing
    ? 0
    : Number.parseInt(
        isBlank(form.cuotasPagadas) ? '0' : form.cuotasPagadas,
        10,
      )
  if (
    !Number.isInteger(cuotasPagadas) ||
    cuotasPagadas < 0 ||
    cuotasPagadas > cuotasTotales
  ) {
    return {
      error:
        'Las cuotas ya pagadas deben estar entre cero y el total de cuotas.',
    }
  }
  if (!form.fechaInicio) {
    return { error: 'Indica la fecha de la primera cuota.' }
  }

  try {
    const fechas = Array.from({ length: cuotasTotales }, (_, index) =>
      addInstallmentDate(form.fechaInicio, form.frecuenciaPago, index),
    )

    // Cuotas que no se pueden tocar porque ya están pagadas o vinculadas.
    const preserved = new Map(
      (planActual?.historialCuotas || [])
        .filter(isPreserved)
        .map((cuota) => [cuota.numero, cuota]),
    )
    const maxPreserved = Math.max(0, ...preserved.keys())
    if (maxPreserved > cuotasTotales) {
      return {
        error: `La cuota ${maxPreserved} ya está pagada: el plan necesita al menos ${maxPreserved} cuotas.`,
      }
    }

    const posicionesLibres = fechas.flatMap((_, index) =>
      preserved.has(index + 1) ? [] : [index],
    )
    const preservedCents = [...preserved.values()].reduce(
      (sum, cuota) => sum + toCents(cuota.monto),
      0,
    )

    const importes = Array(cuotasTotales).fill(null)
    for (const [numero, cuota] of preserved) importes[numero - 1] = cuota.monto

    if (modo === 'cuota') {
      for (const index of posicionesLibres) {
        let cents = toCents(montoCuota)
        if (index === 0 && first.value !== null) cents = toCents(first.value)
        if (index === cuotasTotales - 1 && last.value !== null)
          cents = toCents(last.value)
        importes[index] = fromCents(cents)
      }
    } else if (posicionesLibres.length) {
      const restanteCents = toCents(montoTotal) - preservedCents
      if (restanteCents <= 0) {
        return {
          error:
            'Las cuotas ya pagadas cubren el importe total. Aumenta el total o reduce el número de cuotas.',
        }
      }
      const repartidos = distributeInstallmentAmounts(
        fromCents(restanteCents),
        posicionesLibres.length,
        posicionesLibres[0] === 0 ? first.value : null,
        posicionesLibres.at(-1) === cuotasTotales - 1 ? last.value : null,
      )
      posicionesLibres.forEach((index, position) => {
        importes[index] = repartidos[position]
      })
    } else if (preservedCents !== toCents(montoTotal)) {
      return {
        error:
          'Todas las cuotas están pagadas: el importe total debe ser la suma de lo pagado.',
      }
    }

    const historialCuotas = importes.map((monto, index) => {
      const numero = index + 1
      const kept = preserved.get(numero)
      if (kept) return kept
      const fecha = fechas[index]
      if (index < cuotasPagadas) {
        if (fecha > today) {
          throw new Error(
            `La cuota ${numero} vence el ${fecha} y todavía no ha llegado. Indica solo las cuotas que ya pagaste.`,
          )
        }
        return {
          numero,
          monto,
          fecha,
          pagada: true,
          fechaPago: fecha,
          notas: PAID_BEFORE_TRACKING_NOTE,
        }
      }
      return { numero, monto, pagada: false, fecha }
    })

    const totalCents = historialCuotas.reduce(
      (sum, cuota) => sum + toCents(cuota.monto),
      0,
    )
    return {
      montoTotal: fromCents(totalCents),
      cuotasTotales,
      historialCuotas,
      precioContado: cashPrice.value,
    }
  } catch (err) {
    return {
      error: err.message || 'No se pudo calcular el calendario de cuotas.',
    }
  }
}

/**
 * Resumen de una compra a cuotas para la lista: próxima cuota, cuotas
 * vencidas sin pagar, lo que falta, la fecha de la última cuota y el coste
 * de financiación si se conoce el precio al contado.
 */
export function summarizeInstallmentPlan(
  compra,
  today = localDateInputValue(),
) {
  const cuotas = (compra?.historialCuotas || [])
    .slice()
    .sort((a, b) => a.numero - b.numero)
  const pendientes = cuotas.filter((cuota) => !cuota.pagada)
  const pagadas = cuotas.length - pendientes.length
  const restanteCents = pendientes.reduce(
    (sum, cuota) => sum + toCents(cuota.monto),
    0,
  )
  const vencidas = pendientes.filter(
    (cuota) => cuota.fecha && cuota.fecha < today,
  )
  const totalCents = toCents(compra?.montoTotal || 0)
  const contadoCents =
    compra?.precioContado > 0 ? toCents(compra.precioContado) : null
  const costeCents = contadoCents === null ? null : totalCents - contadoCents

  return {
    pagadas,
    total: cuotas.length,
    porcentaje: cuotas.length ? (pagadas / cuotas.length) * 100 : 0,
    proxima: pendientes[0] || null,
    vencidas: vencidas.length,
    importeVencido: fromCents(
      vencidas.reduce((sum, cuota) => sum + toCents(cuota.monto), 0),
    ),
    restante: fromCents(restanteCents),
    pagado: fromCents(totalCents - restanteCents),
    fechaFin: cuotas.at(-1)?.fecha || null,
    terminada: cuotas.length > 0 && pendientes.length === 0,
    costeFinanciacion: costeCents === null ? null : fromCents(costeCents),
    porcentajeFinanciacion:
      costeCents === null || !contadoCents
        ? null
        : Math.round((costeCents / contadoCents) * 1000) / 10,
  }
}
