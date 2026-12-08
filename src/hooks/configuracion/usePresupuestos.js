import { useRef, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { localDateInputValue } from '@/lib/finance-core'

function emptyPresupuesto(category = 'Alimentación') {
  return {
    month: localDateInputValue().slice(0, 7),
    category,
    amount: '',
    notes: '',
  }
}

/** Estado y acciones de los presupuestos mensuales en Gestión financiera. */
export function usePresupuestos({ confirm, setError, categoriasDisponibles }) {
  const [presupuestos, setPresupuestos] = useState([])
  const [presupuestoForm, setPresupuestoForm] = useState(() =>
    emptyPresupuesto(),
  )
  const [mostrarFormPresupuesto, setMostrarFormPresupuesto] = useState(false)
  const [editingPresupuestoId, setEditingPresupuestoId] = useState(null)
  const [guardandoPresupuesto, setGuardandoPresupuesto] = useState(false)
  const guardandoPresupuestoRef = useRef(false)

  const abrirNuevoPresupuesto = () => {
    setEditingPresupuestoId(null)
    setPresupuestoForm(
      emptyPresupuesto(
        categoriasDisponibles.find(
          (category) => category.toLowerCase() === 'alimentación',
        ) ||
          categoriasDisponibles[0] ||
          'Otros',
      ),
    )
    setMostrarFormPresupuesto(true)
  }

  const editarPresupuesto = (item) => {
    setEditingPresupuestoId(item.id)
    setPresupuestoForm({
      month: item.month,
      category: item.category,
      amount: String(item.amount),
      notes: item.notes || '',
    })
    setMostrarFormPresupuesto(true)
  }

  const guardarPresupuesto = async (event) => {
    event.preventDefault()

    // Prevent double taps or repeated submit events from creating two POST requests.
    // The ref is set synchronously, before the first await, so a second event is ignored.
    if (guardandoPresupuestoRef.current) return

    const amount = Number(presupuestoForm.amount)
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(presupuestoForm.month) ||
      !presupuestoForm.category.trim() ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      setError('Revisa el mes, la categoría y el importe del presupuesto.')
      return
    }

    guardandoPresupuestoRef.current = true
    setGuardandoPresupuesto(true)
    try {
      setError(null)
      const response = await apiFetch('/api/presupuestos', {
        method: editingPresupuestoId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editingPresupuestoId ? { id: editingPresupuestoId } : {}),
          ...presupuestoForm,
          amount,
        }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo guardar el presupuesto.')
      setPresupuestos((current) =>
        editingPresupuestoId
          ? current.map((item) =>
              item.id === editingPresupuestoId ? result : item,
            )
          : [...current, result],
      )
      setMostrarFormPresupuesto(false)
      setEditingPresupuestoId(null)
      setPresupuestoForm(emptyPresupuesto())
    } catch (err) {
      setError(err.message || 'No se pudo guardar el presupuesto.')
    } finally {
      guardandoPresupuestoRef.current = false
      setGuardandoPresupuesto(false)
    }
  }

  const eliminarPresupuesto = async (item) => {
    const approved = await confirm({
      title: '¿Eliminar este presupuesto?',
      description: `Se eliminará el presupuesto de ${item.category} para ${item.month}. Los gastos e ingresos reales ya registrados se conservarán.`,
      confirmLabel: 'Eliminar presupuesto',
    })
    if (!approved) return
    try {
      const response = await apiFetch('/api/presupuestos', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      })
      const result = await response.json()
      if (!response.ok)
        throw new Error(result.error || 'No se pudo eliminar el presupuesto.')
      setPresupuestos((current) => current.filter((row) => row.id !== item.id))
    } catch (err) {
      setError(err.message || 'No se pudo eliminar el presupuesto.')
    }
  }

  return {
    presupuestos,
    setPresupuestos,
    presupuestoForm,
    setPresupuestoForm,
    mostrarFormPresupuesto,
    setMostrarFormPresupuesto,
    editingPresupuestoId,
    setEditingPresupuestoId,
    guardandoPresupuesto,
    abrirNuevoPresupuesto,
    editarPresupuesto,
    guardarPresupuesto,
    eliminarPresupuesto,
  }
}
