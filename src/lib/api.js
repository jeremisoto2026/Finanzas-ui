import { apiFetch } from '@/lib/supabase'

export { apiFetch }

export async function getIngresos() {
  const res = await apiFetch('/api/ingresos')
  if (!res.ok) throw new Error('Error al cargar ingresos')
  return res.json()
}

export async function getGastos() {
  const res = await apiFetch('/api/gastos')
  if (!res.ok) throw new Error('Error al cargar gastos')
  return res.json()
}