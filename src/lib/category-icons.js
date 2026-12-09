import {
  Baby,
  Banknote,
  Briefcase,
  CalendarClock,
  CarFront,
  CirclePlus,
  Coffee,
  Dumbbell,
  Ellipsis,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HandCoins,
  HandHeart,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  Package,
  PawPrint,
  Plane,
  Receipt,
  RefreshCcw,
  Repeat,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Store,
  Tag,
  TrendingUp,
  Truck,
  Tv,
  UserRound,
  Utensils,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react'
import {
  DEFAULT_EXPENSE_CATEGORY_DEFINITIONS,
  DEFAULT_INCOME_CATEGORY_DEFINITIONS,
} from './category-catalog.js'
import { normalizeCategoryName } from './category-utils.js'

/**
 * Un solo sitio para el icono y el color de cada categoría en toda la app.
 * Las claves (`icon_key`) son las que guarda la base de datos y las que se
 * eligen en Ajustes › Categorías.
 */
export const CATEGORY_ICON_COMPONENTS = {
  house: House,
  'shopping-basket': ShoppingBasket,
  'car-front': CarFront,
  'heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap,
  shirt: Shirt,
  utensils: Utensils,
  'gamepad-2': Gamepad2,
  zap: Zap,
  smartphone: Smartphone,
  repeat: Repeat,
  'shield-check': ShieldCheck,
  wallet: Wallet,
  'user-round': UserRound,
  plane: Plane,
  'paw-print': PawPrint,
  receipt: Receipt,
  package: Package,
  briefcase: Briefcase,
  'calendar-clock': CalendarClock,
  'hand-coins': HandCoins,
  'hand-heart': HandHeart,
  tag: Tag,
  'refresh-ccw': RefreshCcw,
  gift: Gift,
  'trending-up': TrendingUp,
  'plus-circle': CirclePlus,
  wifi: Wifi,
  truck: Truck,
  more: Ellipsis,
}

const DEFAULTS = new Map(
  [
    ...DEFAULT_EXPENSE_CATEGORY_DEFINITIONS,
    ...DEFAULT_INCOME_CATEGORY_DEFINITIONS,
  ].map((item) => [normalizeCategoryName(item.name), item]),
)

// Para categorías propias o antiguas sin icono guardado: se adivina por el
// nombre. Van de lo más concreto a lo más general.
const KEYWORDS = [
  [/pr[eé]stamo|deuda|cr[eé]dito/i, HandCoins, '#f87171'],
  [/n[oó]mina|salario|sueldo|pensi/i, Briefcase, '#22c55e'],
  [/bizum|transfer/i, Banknote, '#34d399'],
  [/aliment|supermerc|mercado|compra/i, ShoppingBasket, '#34d399'],
  [/restaur|comida fuera|\bbares?\b|cafeter/i, Utensils, '#f59e0b'],
  [/caf[eé]/i, Coffee, '#f59e0b'],
  [/gasolin|combust|carburante/i, Fuel, '#fbbf24'],
  [/transport|coche|moto|taxi|parking|aparcamiento/i, CarFront, '#fbbf24'],
  [/suscrip|stream|netflix|spotify/i, Tv, '#2dd4bf'],
  [/gimnas|deporte|fitness/i, Dumbbell, '#f472b6'],
  [/salud|farmac|m[eé]dic|dentist/i, HeartPulse, '#f472b6'],
  [/peluquer|barber|belleza|cuidado|higiene|est[eé]tica/i, Scissors, '#a3a3a3'],
  [/ropa|calzado|vestim/i, Shirt, '#fb923c'],
  [/alquiler|vivienda|hipoteca|hogar|casa/i, House, '#60a5fa'],
  [/luz|agua|gas\b|suministro|electricidad/i, Zap, '#facc15'],
  [/internet|fibra|wifi/i, Wifi, '#38bdf8'],
  [/tel[eé]f|m[oó]vil/i, Smartphone, '#38bdf8'],
  [/tecnolog|electr[oó]nic|ordenador|inform[aá]tic/i, Laptop, '#38bdf8'],
  [/seguro/i, ShieldCheck, '#818cf8'],
  [/viaje|vuelo|hotel|vacacion/i, Plane, '#60a5fa'],
  [/mascota|veterin|perro|gato/i, PawPrint, '#d97706'],
  [/beb[eé]|hijo|guarder|colegio/i, Baby, '#f9a8d4'],
  [/educa|formaci|curso|libro|universi/i, GraduationCap, '#a78bfa'],
  [/impuesto|tasa|hacienda|multa/i, Landmark, '#94a3b8'],
  [/banco|comisi|financ/i, Wallet, '#f87171'],
  [/ocio|entreten|juego|cine|concierto/i, Gamepad2, '#c084fc'],
  [/regalo|donaci/i, Gift, '#f472b6'],
  [/reembols|devoluci/i, RefreshCcw, '#38bdf8'],
  [/inversi|inter[eé]s|dividend/i, TrendingUp, '#34d399'],
  [/venta|negocio|freelance|aut[oó]nom/i, Store, '#a78bfa'],
  [/propina/i, HandCoins, '#fbbf24'],
  [/ayuda|prestaci|subsidio|beca/i, HandHeart, '#f472b6'],
]

const FALLBACK = {
  expense: { Icon: Package, color: '#94a3b8' },
  income: { Icon: Wallet, color: '#34d399' },
}

/**
 * Icono y color de una categoría. Prioridad: lo que el usuario eligió para
 * esa categoría, después el catálogo por defecto y por último el nombre.
 */
export function categoryVisual(name, direction = 'expense', userCategories) {
  const key = normalizeCategoryName(name)
  const saved = userCategories?.get?.(key)
  const fromCatalog = DEFAULTS.get(key)
  const iconKey = saved?.iconKey || fromCatalog?.iconKey
  const color = saved?.colorHex || fromCatalog?.colorHex
  const known = iconKey && CATEGORY_ICON_COMPONENTS[iconKey]
  if (known && iconKey !== 'tag') {
    return { Icon: known, color: color || FALLBACK[direction].color }
  }
  const match = KEYWORDS.find(([pattern]) => pattern.test(String(name || '')))
  if (match) return { Icon: match[1], color: color || match[2] }
  return {
    Icon: known || FALLBACK[direction].Icon,
    color: color || FALLBACK[direction].color,
  }
}
