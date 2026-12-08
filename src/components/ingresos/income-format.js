import {
  Briefcase,
  Gift,
  House,
  RotateCcw,
  Smartphone,
  Store,
  TrendingUp,
  Wallet,
} from 'lucide-react'

export const PERIOD_NAMES = { semana: 'Semana', mes: 'Mes', ano: 'Año' }

const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  useGrouping: 'always',
  currency: 'EUR',
})
export const formatEuros = (value) => euroFormatter.format(Number(value || 0))

const CATEGORY_ICONS = [
  [/n[oó]mina|salario|sueldo|pensi/i, Briefcase],
  [/bizum/i, Smartphone],
  [/venta|negocio|freelance|aut[oó]nom/i, Store],
  [/inversi|inter[eé]s|dividend/i, TrendingUp],
  [/reembols|devoluci/i, RotateCcw],
  [/regalo/i, Gift],
  [/alquiler/i, House],
]

export function categoryIcon(name) {
  const match = CATEGORY_ICONS.find(([pattern]) =>
    pattern.test(String(name || '')),
  )
  return match ? match[1] : Wallet
}
