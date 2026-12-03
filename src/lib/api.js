import { apiFetch } from '@/lib/supabase'

export { apiFetch }

export async function getIngresos({ signal } = {}) {
  const res = await apiFetch('/api/ingresos', { cache: 'no-store', signal })
  if (!res.ok) throw new Error('Error al cargar ingresos')
  const data = await res.json()
  if (!Array.isArray(data))
    throw new Error('La respuesta de ingresos no tiene el formato esperado.')
  return data
}

export async function getGastos({ signal } = {}) {
  const res = await apiFetch('/api/gastos', { cache: 'no-store', signal })
  if (!res.ok) throw new Error('Error al cargar gastos')
  const data = await res.json()
  if (!Array.isArray(data))
    throw new Error('La respuesta de gastos no tiene el formato esperado.')
  return data
}
