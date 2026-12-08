import { useCallback, useRef, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { localDateInputValue } from '@/lib/finance-core'
import {
  describeAmountDifference,
  formatAmountInput,
  parsePaidAmount,
} from '@/lib/fixed-payment-amounts'
import { useDialogFocus } from '@/lib/useDialogFocus'

function emptyPagoFijo() {
  return {
    nombre: '',
    monto: '',
    metodo: 'Tarjeta',
    categoria: 'Otros gastos',
    frecuencia: 'mensual',
    fechaInicio: localDateInputValue(),
    notificacion: true,
    notas: '',
    montoVariable: false,
  }
}

/** Estado y acciones de los pagos fijos en Gestión financiera. */
export function usePagosFijos({
  confirm,
  setError,
  setMensaje,
  cuentasDisponibles,
}) {
  const [pagosFijos, setPagosFijos] = useState([])
  const [pagoFijo, setPagoFijo] = useState(emptyPagoFijo)
  const [mostrarFormPagoFijo, setMostrarFormPagoFijo] = useState(false)
  const [editingPagoFijoId, setEditingPagoFijoId] = useState(null)
  const [pagoFijoDialog, setPagoFijoDialog] = useState(null)
  const [guardandoPagoFijo, setGuardandoPagoFijo] = useState(false)
  const guardandoPagoFijoRef = useRef(false)
  const closePagoFijoDialog = useCallback(() => setPagoFijoDialog(null), [])
  const pagoFijoDialogRef = useDialogFocus(
    Boolean(pagoFijoDialog),
    closePagoFijoDialog,
  )

  const abrirNuevoPagoFijo = () => {
    setEditingPagoFijoId(null)
    setPagoFijo(emptyPagoFijo())
    setMostrarFormPagoFijo(true)
  }

  /** Abre el formulario relleno con un cargo repetido detectado en los gastos. */
  const crearPagoFijoDesdeDeteccion = (candidate, categorias) => {
    const preferred = [candidate.categoria, 'Suscripciones', 'Otros gastos']
    setEditingPagoFijoId(null)
    setPagoFijo({
      nombre: candidate.nombre,
      monto: String(candidate.monto),
      metodo: candidate.metodo || 'Tarjeta',
      categoria:
        preferred.find((name) => name && categorias.includes(name)) ||
        'Otros gastos',
      frecuencia: candidate.frecuencia,
      fechaInicio: candidate.proximaFecha,
      notificacion: true,
      notas: 'Detectado a partir de tus gastos repetidos.',
      montoVariable: false,
    })
    setMostrarFormPagoFijo(true)
  }

  const editarPagoFijo = (pago) => {
    setEditingPagoFijoId(pago.id)
    setPagoFijo({
      nombre: pago.nombre || '',
      monto: String(pago.monto ?? ''),
      metodo: pago.metodo || 'Tarjeta',
      categoria: pago.categoria || 'Servicios',
      frecuencia: pago.frecuencia || 'mensual',
      fechaInicio: pago.fechaInicio || '',
      notificacion: Boolean(pago.notificacion),
      notas: pago.notas || '',
      montoVariable: Boolean(pago.montoVariable),
    })
    setMostrarFormPagoFijo(true)
  }

  const guardarPagoFijo = async () => {
    const amount = Number(pagoFijo.monto)
    if (!pagoFijo.nombre.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError('Completa el nombre y un importe válido mayor que cero.')
      return
    }

    try {
      const response = await apiFetch('/api/pagos-fijos', {
        method: editingPagoFijoId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingPagoFijoId ? { id: editingPagoFijoId } : {}),
          ...pagoFijo,
          monto: amount,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar el pago fijo.')
      setPagosFijos((current) =>
        editingPagoFijoId
          ? current.map((item) =>
              item.id === editingPagoFijoId ? { ...item, ...result } : item,
            )
          : [...current, result],
      )
      setPagoFijo(emptyPagoFijo())
      setEditingPagoFijoId(null)
      setMostrarFormPagoFijo(false)
    } catch (err) {
      setError(err.message || 'No se pudo guardar el pago fijo.')
    }
  }

  const abrirPagoFijoDialog = (pago) => {
    if (!pago.fechaInicio) {
      setError('Este pago fijo no tiene una fecha de vencimiento configurada.')
      return
    }
    if (pago.periodoBloqueado) {
      setError(
        `El siguiente periodo estará disponible el ${pago.fechaInicio}. No puedes adelantar otro pago.`,
      )
      return
    }
    setPagoFijoDialog({
      pago,
      accountId: cuentasDisponibles[0]?.id || '',
      paidOn: localDateInputValue(),
      amount: formatAmountInput(pago.monto),
    })
  }

  const registrarPagoFijo = async (event) => {
    event.preventDefault()
    if (guardandoPagoFijoRef.current || !pagoFijoDialog) return
    if (!pagoFijoDialog.accountId) {
      setError('Selecciona la cuenta desde la que pagaste.')
      return
    }
    const paidAmount = parsePaidAmount(pagoFijoDialog.amount)
    if (paidAmount === null) {
      setError('Indica el importe que pagaste, mayor que cero.')
      return
    }
    guardandoPagoFijoRef.current = true
    setGuardandoPagoFijo(true)
    try {
      setError(null)
      const response = await apiFetch('/api/pagos-fijos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_paid',
          id: pagoFijoDialog.pago.id,
          accountId: pagoFijoDialog.accountId,
          paidOn: pagoFijoDialog.paidOn,
          periodKey: pagoFijoDialog.pago.fechaInicio,
          amount: paidAmount,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo registrar el pago fijo.')
      const refreshed = await apiFetch('/api/pagos-fijos', {
        cache: 'no-store',
      })
      if (refreshed.ok) setPagosFijos(await refreshed.json())
      const difference = describeAmountDifference(
        paidAmount,
        pagoFijoDialog.pago.monto,
      )
      setPagoFijoDialog(null)
      setMensaje({
        type: 'success',
        message: result.alreadyRecorded
          ? 'Este periodo ya estaba registrado. No se ha creado otro gasto.'
          : 'Pago fijo registrado: el gasto ya está en el historial y se ha actualizado el saldo.' +
            (difference && difference.tone !== 'equal'
              ? ' Pagaste ' + difference.text + '.'
              : ''),
      })
    } catch (err) {
      setError(err.message || 'No se pudo registrar el pago fijo.')
    } finally {
      guardandoPagoFijoRef.current = false
      setGuardandoPagoFijo(false)
    }
  }

  const toggleActivoPagoFijo = async (id, activoActual) => {
    try {
      const res = await apiFetch('/api/pagos-fijos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, activo: !activoActual }),
      })

      if (res.ok) {
        setPagosFijos(
          pagosFijos.map((pago) =>
            pago.id === id ? { ...pago, activo: !activoActual } : pago,
          ),
        )
      }
    } catch (error) {
      console.error('Error actualizando pago fijo:', error)
      setError('Error al actualizar el estado del pago fijo')
    }
  }

  /** Deja de reconocer los comercios aprendidos para este pago fijo. */
  const olvidarComerciosPagoFijo = async (pago) => {
    const approved = await confirm({
      title: '¿Olvidar los comercios de este pago fijo?',
      description: `La app dejará de reconocer solos los cargos de «${pago.nombre}». Podrás volver a enseñárselo vinculando un gasto detectado.`,
      confirmLabel: 'Olvidar comercios',
    })
    if (!approved) return
    try {
      setError(null)
      const response = await apiFetch('/api/pagos-fijos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pago.id, comerciosRecordados: [] }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudieron olvidar los comercios.')
      setPagosFijos((current) =>
        current.map((item) =>
          item.id === pago.id ? { ...item, comerciosRecordados: [] } : item,
        ),
      )
    } catch (err) {
      setError(err.message || 'No se pudieron olvidar los comercios.')
    }
  }

  const eliminarPagoFijo = async (id, nombre) => {
    const approved = await confirm({
      title: '¿Eliminar este pago fijo?',
      description: `Se cancelará "${nombre}" y dejará de aparecer entre tus pagos activos. Los movimientos anteriores no se modificarán.`,
      confirmLabel: 'Eliminar pago fijo',
    })
    if (!approved) return

    try {
      setError(null)
      const res = await apiFetch('/api/pagos-fijos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const result = await res.json()
      if (!res.ok)
        throw new Error(result.error || 'No se pudo eliminar el pago fijo.')
      setPagosFijos((current) => current.filter((p) => p.id !== id))
    } catch (error) {
      console.error('Error eliminando pago fijo:', error)
      setError(error.message || 'Error al eliminar el pago fijo.')
    }
  }

  return {
    pagosFijos,
    setPagosFijos,
    pagoFijo,
    setPagoFijo,
    mostrarFormPagoFijo,
    setMostrarFormPagoFijo,
    editingPagoFijoId,
    setEditingPagoFijoId,
    pagoFijoDialog,
    setPagoFijoDialog,
    pagoFijoDialogRef,
    closePagoFijoDialog,
    guardandoPagoFijo,
    abrirNuevoPagoFijo,
    crearPagoFijoDesdeDeteccion,
    editarPagoFijo,
    guardarPagoFijo,
    abrirPagoFijoDialog,
    registrarPagoFijo,
    toggleActivoPagoFijo,
    olvidarComerciosPagoFijo,
    eliminarPagoFijo,
  }
}
