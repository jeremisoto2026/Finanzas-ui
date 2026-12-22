import { useRef, useState } from 'react'
import { apiFetch } from '@/lib/api'
import { localDateInputValue } from '@/lib/finance-core'
import { planAutomaticBudgetCopy } from '@/lib/budget-copy'

const AUTO_COPY_KEY = 'finanzas:presupuestos-copia-automatica'

function emptyPresupuesto(
  category = 'Alimentación',
  month = localDateInputValue().slice(0, 7),
) {
  return {
    month,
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

  const abrirNuevoPresupuesto = (month) => {
    setEditingPresupuestoId(null)
    setPresupuestoForm(
      emptyPresupuesto(
        categoriasDisponibles.find(
          (category) => category.toLowerCase() === 'alimentación',
        ) ||
          categoriasDisponibles[0] ||
          'Otros',
        typeof month === 'string' ? month : undefined,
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

  const [copiandoPresupuestos, setCopiandoPresupuestos] = useState(false)
  const copiandoRef = useRef(false)

  /** Crea en el mes de destino los presupuestos del mes de origen (plan de budget-copy). */
  const copiarPresupuestos = async (plan, describirMes) => {
    if (!plan?.items?.length || copiandoRef.current) return
    const approved = await confirm({
      title: `¿Copiar presupuestos a ${describirMes(plan.targetMonth)}?`,
      description: `Se crearán ${plan.items.length} ${plan.items.length === 1 ? 'presupuesto' : 'presupuestos'} en ${describirMes(plan.targetMonth)} con los mismos importes que en ${describirMes(plan.sourceMonth)}. Podrás cambiarlos o borrarlos después.`,
      confirmLabel: 'Copiar presupuestos',
    })
    if (!approved) return
    copiandoRef.current = true
    setCopiandoPresupuestos(true)
    setError(null)
    const creados = []
    try {
      for (const item of plan.items) {
        const response = await apiFetch('/api/presupuestos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        })
        const result = await response.json()
        if (!response.ok)
          throw new Error(
            result.error || 'No se pudieron copiar todos los presupuestos.',
          )
        creados.push(result)
      }
    } catch (err) {
      setError(
        (err.message || 'No se pudieron copiar todos los presupuestos.') +
          (creados.length
            ? ` Se copiaron ${creados.length} de ${plan.items.length}.`
            : ''),
      )
    } finally {
      if (creados.length) setPresupuestos((current) => [...current, ...creados])
      copiandoRef.current = false
      setCopiandoPresupuestos(false)
    }
  }

  /**
   * Al empezar un mes sin presupuestos, se repiten los del último mes que los
   * tenga. Se intenta una sola vez por mes en este dispositivo: si luego borras
   * todos los del mes, no vuelven a aparecer.
   */
  const copiarAutomaticamente = async (lista) => {
    const month = localDateInputValue().slice(0, 7)
    const plan = planAutomaticBudgetCopy(lista, month)
    if (!plan || copiandoRef.current) return
    try {
      if (window.localStorage.getItem(AUTO_COPY_KEY) === month) return
      window.localStorage.setItem(AUTO_COPY_KEY, month)
    } catch {
      // Sin almacenamiento local se copia igualmente; el mes ya no estará vacío.
    }
    copiandoRef.current = true
    const creados = []
    try {
      for (const item of plan.items) {
        const response = await apiFetch('/api/presupuestos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error)
        creados.push(result)
      }
    } catch (err) {
      setError(
        'No se pudieron repetir todos los presupuestos de este mes. Puedes copiarlos desde Presupuestos.',
      )
      console.error('Copia automática de presupuestos:', err)
    } finally {
      if (creados.length) setPresupuestos((current) => [...current, ...creados])
      copiandoRef.current = false
    }
  }

  const eliminarPresupuesto = async (item) => {
    const approved = await confirm({
      title: '¿Eliminar este presupuesto?',
      description: `Se eliminará el presupuesto de ${item.category} de ${new Date(item.month + '-01T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}. Tus gastos no se tocan y el mes siguiente ya no lo repetirá.`,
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
    copiarPresupuestos,
    copiarAutomaticamente,
    copiandoPresupuestos,
  }
}
