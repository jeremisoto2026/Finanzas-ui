import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiFetch, getGastos, getIngresos } from '@/lib/api'
import { transactionQueryKeys } from '@/lib/transaction-queries'
import { buildAffordabilityBase } from '@/lib/affordability'

const CUSHION_KEY = 'finanzas:colchon-seguridad:v1'
export const AFFORDABILITY_SOURCES_KEY = ['affordability', 'sources']

export function madridToday() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
}

function readCushion() {
  try {
    const value = Number(window.localStorage.getItem(CUSHION_KEY))
    return Number.isSafeInteger(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

async function loadList(path, signal, message) {
  const response = await apiFetch(path, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(message)
  const data = await response.json()
  if (!Array.isArray(data)) throw new Error(message)
  return data
}

async function loadSources({ signal }) {
  const [accounts, reservations, fixedPayments, installmentPlans] =
    await Promise.all([
      loadList('/api/cuentas', signal, 'No se pudieron cargar tus cuentas.'),
      loadList(
        '/api/compromisos?resource=reservations',
        signal,
        'No se pudieron cargar tus reservas.',
      ),
      loadList(
        '/api/pagos-fijos',
        signal,
        'No se pudieron cargar tus pagos fijos.',
      ),
      loadList(
        '/api/compras-cuotas',
        signal,
        'No se pudieron cargar tus compras a plazos.',
      ),
    ])
  // Las deudas son opcionales: si fallan, el cálculo sigue sin ellas.
  const debts = await loadList('/api/deudas', signal, '').catch(() => [])
  return { accounts, reservations, fixedPayments, installmentPlans, debts }
}

/** Datos y cálculo base de «¿Me lo puedo permitir?». */
export function useAffordability() {
  const expensesQuery = useQuery({
    queryKey: transactionQueryKeys.expenses,
    queryFn: ({ signal }) => getGastos({ signal }),
  })
  const incomesQuery = useQuery({
    queryKey: transactionQueryKeys.incomes,
    queryFn: ({ signal }) => getIngresos({ signal }),
  })
  const sourcesQuery = useQuery({
    queryKey: AFFORDABILITY_SOURCES_KEY,
    queryFn: loadSources,
    staleTime: 30000,
  })
  const [cushionCents, setCushionState] = useState(readCushion)
  const refetchSources = sourcesQuery.refetch

  useEffect(() => {
    const refresh = () => void refetchSources()
    window.addEventListener('finanzas:data-changed', refresh)
    return () => window.removeEventListener('finanzas:data-changed', refresh)
  }, [refetchSources])

  const setCushionCents = useCallback((value) => {
    const cents = Math.max(0, Math.round(Number(value) || 0))
    setCushionState(cents)
    try {
      if (cents > 0) window.localStorage.setItem(CUSHION_KEY, String(cents))
      else window.localStorage.removeItem(CUSHION_KEY)
    } catch {
      // Sin almacenamiento local el colchón solo dura esta sesión.
    }
  }, [])

  const loading =
    expensesQuery.isPending || incomesQuery.isPending || sourcesQuery.isPending
  const error =
    sourcesQuery.error?.message ||
    expensesQuery.error?.message ||
    incomesQuery.error?.message ||
    ''

  const base = useMemo(() => {
    if (loading || error || !sourcesQuery.data) return null
    return buildAffordabilityBase({
      ...sourcesQuery.data,
      expenses: expensesQuery.data,
      incomes: incomesQuery.data,
      cushionCents,
      today: madridToday(),
    })
  }, [
    loading,
    error,
    sourcesQuery.data,
    expensesQuery.data,
    incomesQuery.data,
    cushionCents,
  ])

  const reload = useCallback(() => {
    void refetchSources()
    void expensesQuery.refetch()
    void incomesQuery.refetch()
  }, [refetchSources, expensesQuery, incomesQuery])

  return { base, loading, error, cushionCents, setCushionCents, reload }
}
