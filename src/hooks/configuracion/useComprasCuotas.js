import { useCallback, useRef, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { localDateInputValue, sumMoney } from '@/lib/finance-core'
import { formatAmountInput } from '@/lib/fixed-payment-amounts'
import { buildInstallmentPlanDraft } from '@/lib/installment-plan-draft'
import { useDialogFocus } from '@/lib/useDialogFocus'

export function emptyCompraCuotas() {
  return {
    concepto: '',
    modoImporte: 'total',
    montoTotal: '',
    montoCuota: '',
    precioContado: '',
    cuotasTotales: '12',
    cuotasPagadas: '0',
    montoPrimeraCuota: '',
    montoUltimaCuota: '',
    fechaInicio: localDateInputValue(),
    metodo: 'Tarjeta',
    categoria: 'Otros gastos',
    frecuenciaPago: 'mensual',
  }
}

/** Estado y acciones de las compras a cuotas en Gestión financiera. */
export function useComprasCuotas({
  confirm,
  setError,
  setMensaje,
  cuentasDisponibles,
}) {
  const [comprasCuotas, setComprasCuotas] = useState([])
  const [compraCuotas, setCompraCuotas] = useState(emptyCompraCuotas)
  const [mostrarFormCuotas, setMostrarFormCuotas] = useState(false)
  const [editingCompraCuotasId, setEditingCompraCuotasId] = useState(null)
  const [guardandoCompraCuotas, setGuardandoCompraCuotas] = useState(false)
  const guardandoCompraCuotasRef = useRef(false)
  const [editingCalendarioId, setEditingCalendarioId] = useState(null)
  const [historialEditable, setHistorialEditable] = useState([])
  const [pagoCuotaDialog, setPagoCuotaDialog] = useState(null)
  const [guardandoPagoCuota, setGuardandoPagoCuota] = useState(false)
  const closePagoCuotaDialog = useCallback(() => setPagoCuotaDialog(null), [])
  const pagoCuotaDialogRef = useDialogFocus(
    Boolean(pagoCuotaDialog),
    closePagoCuotaDialog,
  )

  const abrirNuevaCompraCuotas = () => {
    setEditingCompraCuotasId(null)
    setCompraCuotas({ ...emptyCompraCuotas(), notas: '' })
    setMostrarFormCuotas(true)
  }

  const abrirEdicionCompraCuotas = (compra) => {
    setEditingCompraCuotasId(compra.id)
    const cuotas = compra.historialCuotas || []
    const primera = cuotas[0]?.monto
    const ultima = cuotas.at(-1)?.monto
    const intermedia = cuotas[1]?.monto ?? primera
    setCompraCuotas({
      concepto: compra.concepto || '',
      modoImporte: 'total',
      montoTotal: formatAmountInput(compra.montoTotal),
      montoCuota: formatAmountInput(intermedia),
      precioContado: compra.precioContado
        ? formatAmountInput(compra.precioContado)
        : '',
      cuotasTotales: String(compra.cuotasTotales ?? cuotas.length ?? ''),
      cuotasPagadas: '0',
      // Solo se rellenan si de verdad son distintas de las demás cuotas.
      montoPrimeraCuota:
        cuotas.length > 1 && primera !== intermedia
          ? formatAmountInput(primera)
          : '',
      montoUltimaCuota:
        cuotas.length > 2 && ultima !== intermedia
          ? formatAmountInput(ultima)
          : '',
      fechaInicio: compra.fechaInicio || localDateInputValue(),
      metodo: compra.metodo || 'Tarjeta',
      categoria: compra.categoria || 'Otros gastos',
      frecuenciaPago: compra.frecuenciaPago || 'mensual',
      notas: compra.notas || '',
    })
    setMostrarFormCuotas(true)
  }

  const guardarCompraCuotas = async () => {
    if (guardandoCompraCuotasRef.current) return
    setMensaje(null)
    const planActual = editingCompraCuotasId
      ? comprasCuotas.find((item) => item.id === editingCompraCuotasId)
      : null
    const draft = buildInstallmentPlanDraft(compraCuotas, {
      planActual,
      editing: Boolean(editingCompraCuotasId),
    })
    if (draft.error) {
      setMensaje({ type: 'error', message: draft.error })
      return
    }
    const { montoTotal, cuotasTotales, historialCuotas, precioContado } = draft

    guardandoCompraCuotasRef.current = true
    setGuardandoCompraCuotas(true)
    try {
      setMensaje(null)
      const res = await apiFetch('/api/compras-cuotas', {
        method: editingCompraCuotasId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingCompraCuotasId ? { id: editingCompraCuotasId } : {}),
          concepto: compraCuotas.concepto.trim(),
          montoTotal,
          cuotasTotales,
          fechaInicio: compraCuotas.fechaInicio,
          frecuenciaPago: compraCuotas.frecuenciaPago,
          categoria: compraCuotas.categoria,
          metodo: compraCuotas.metodo,
          notas: compraCuotas.notas || '',
          precioContado,
          historialCuotas,
        }),
      })
      if (!res.ok) {
        const errorData = await res.json()
        throw new Error(
          errorData.error || 'Error al guardar la compra a cuotas.',
        )
      }
      const nuevaCompra = await res.json()
      setComprasCuotas((current) =>
        editingCompraCuotasId
          ? current.map((item) =>
              item.id === editingCompraCuotasId ? nuevaCompra : item,
            )
          : [...current, nuevaCompra],
      )
      setCompraCuotas(emptyCompraCuotas())
      setMostrarFormCuotas(false)
      setEditingCompraCuotasId(null)
      const yaPagadas = historialCuotas.filter((cuota) => cuota.pagada).length
      setMensaje({
        type: 'success',
        message: editingCompraCuotasId
          ? 'Compra a cuotas actualizada correctamente.'
          : `Compra a cuotas creada: ${cuotasTotales} cuotas por un total de ${formatAmountInput(montoTotal)} €${yaPagadas ? `, con ${yaPagadas} ya pagadas` : ''}.`,
      })
    } catch (err) {
      console.error('Error guardando compra a cuotas:', err)
      setMensaje({
        type: 'error',
        message:
          err.message ||
          'No se pudo guardar la compra a cuotas. Revisa los datos e inténtalo de nuevo.',
      })
    } finally {
      guardandoCompraCuotasRef.current = false
      setGuardandoCompraCuotas(false)
    }
  }

  const abrirDialogoPagoCuota = (compra, cuota) => {
    const cuentaPredeterminada = cuentasDisponibles[0]
    setMensaje(null)
    setPagoCuotaDialog({
      compra,
      cuota,
      modo: 'nuevo',
      accountId: cuentaPredeterminada?.id || '',
      paidOn: cuota.fechaPago || localDateInputValue(),
      existingTransactionId: '',
    })
  }

  const registrarPagoCuota = async (event) => {
    event.preventDefault()
    if (!pagoCuotaDialog) return
    const { compra, cuota, modo, accountId, paidOn, existingTransactionId } =
      pagoCuotaDialog
    if (modo === 'nuevo' && (!accountId || !paidOn)) {
      setMensaje({
        type: 'error',
        message: 'Selecciona la cuenta y la fecha real del cargo.',
      })
      return
    }
    if (modo === 'existente' && !existingTransactionId) {
      setMensaje({
        type: 'error',
        message: 'Selecciona el gasto que ya registraste.',
      })
      return
    }
    try {
      setGuardandoPagoCuota(true)
      setMensaje(null)
      const response = await apiFetch('/api/compras-cuotas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'pay_installment',
          planId: compra.id,
          installmentId: cuota.installmentId,
          accountId: modo === 'nuevo' ? accountId : null,
          paidOn: modo === 'nuevo' ? paidOn : null,
          existingTransactionId:
            modo === 'existente' ? existingTransactionId : null,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(
          result.error || 'No se pudo registrar el pago de la cuota.',
        )
      if (!result.plan)
        throw new Error(
          'El movimiento se registró, pero no se pudo actualizar la vista. Recarga la página para comprobarlo.',
        )
      setComprasCuotas((current) =>
        current.map((item) =>
          item.id === result.plan.id ? result.plan : item,
        ),
      )
      setPagoCuotaDialog(null)
      setMensaje({
        type: 'success',
        message: result.alreadyRecorded
          ? 'Esta cuota ya tenía un movimiento bancario vinculado.'
          : modo === 'existente'
            ? 'El gasto existente quedó vinculado a la cuota. No se creó un cargo duplicado.'
            : 'Pago registrado: se creó el gasto y se actualizó el saldo de la cuenta.',
      })
    } catch (paymentError) {
      console.error('Error registrando el pago de la cuota:', paymentError)
      setMensaje({
        type: 'error',
        message:
          paymentError.message || 'No se pudo registrar el pago de la cuota.',
      })
    } finally {
      setGuardandoPagoCuota(false)
    }
  }

  const toggleActivoCompraCuotas = async (id, activoActual) => {
    try {
      const res = await apiFetch('/api/compras-cuotas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, activo: !activoActual }),
      })

      if (res.ok) {
        setComprasCuotas(
          comprasCuotas.map((compra) =>
            compra.id === id ? { ...compra, activo: !activoActual } : compra,
          ),
        )
      }
    } catch (error) {
      console.error('Error actualizando compra a cuotas:', error)
      setError('Error al actualizar el estado de la compra a cuotas')
    }
  }

  const eliminarCompraCuotas = async (id, concepto) => {
    const approved = await confirm({
      title: '¿Eliminar esta compra a cuotas?',
      description: `Se cancelará "${concepto}" y su calendario de cuotas. Los movimientos de cuotas que ya estén registrados se conservarán.`,
      confirmLabel: 'Eliminar compra',
    })
    if (!approved) return

    try {
      const res = await apiFetch('/api/compras-cuotas', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const result = await res.json()
      if (!res.ok)
        throw new Error(
          result.error || 'No se pudo eliminar la compra a cuotas.',
        )
      setComprasCuotas((current) => current.filter((c) => c.id !== id))
    } catch (error) {
      console.error('Error eliminando compra a cuotas:', error)
      setError(error.message || 'Error al eliminar la compra a cuotas.')
    }
  }

  const abrirEdicionCalendario = (compra) => {
    setEditingCalendarioId(compra.id)
    setHistorialEditable(
      (compra.historialCuotas || []).map((cuota) => ({ ...cuota })),
    )
  }

  const actualizarCuotaEditable = (numero, field, value) => {
    setHistorialEditable((current) =>
      current.map((cuota) =>
        cuota.numero === numero ? { ...cuota, [field]: value } : cuota,
      ),
    )
  }

  const cancelarEdicionCalendario = () => {
    setEditingCalendarioId(null)
    setHistorialEditable([])
  }

  const guardarCalendarioCuotas = async (compra) => {
    const totalCuotas = sumMoney(historialEditable, (cuota) => cuota.monto || 0)
    if (
      Math.round(totalCuotas * 100) !==
      Math.round(Number(compra.montoTotal) * 100)
    ) {
      setError(
        `La suma del calendario es ${totalCuotas.toFixed(2)} €. Debe cuadrar exactamente con el total del plan de ${Number(compra.montoTotal).toFixed(2)} €.`,
      )
      return
    }
    try {
      const response = await apiFetch('/api/compras-cuotas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: compra.id,
          cuotasTotales: historialEditable.length,
          historialCuotas: historialEditable.map((cuota) => ({
            numero: cuota.numero,
            monto: Number(cuota.monto),
            fecha: cuota.fecha,
            pagada: Boolean(cuota.pagada),
            fechaPago: cuota.fechaPago || null,
            notas: cuota.notas || '',
          })),
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo actualizar el calendario.')
      setComprasCuotas((current) =>
        current.map((item) => (item.id === compra.id ? result : item)),
      )
      setEditingCalendarioId(null)
      setHistorialEditable([])
    } catch (err) {
      setError(err.message || 'No se pudo actualizar el calendario.')
    }
  }

  return {
    comprasCuotas,
    setComprasCuotas,
    compraCuotas,
    setCompraCuotas,
    mostrarFormCuotas,
    setMostrarFormCuotas,
    editingCompraCuotasId,
    setEditingCompraCuotasId,
    guardandoCompraCuotas,
    editingCalendarioId,
    historialEditable,
    pagoCuotaDialog,
    setPagoCuotaDialog,
    pagoCuotaDialogRef,
    closePagoCuotaDialog,
    guardandoPagoCuota,
    abrirNuevaCompraCuotas,
    abrirEdicionCompraCuotas,
    guardarCompraCuotas,
    abrirDialogoPagoCuota,
    registrarPagoCuota,
    toggleActivoCompraCuotas,
    eliminarCompraCuotas,
    abrirEdicionCalendario,
    actualizarCuotaEditable,
    guardarCalendarioCuotas,
    cancelarEdicionCalendario,
  }
}
