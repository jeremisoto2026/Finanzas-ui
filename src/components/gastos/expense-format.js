import {
  Coffee,
  Fuel,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  PawPrint,
  Receipt,
  Shirt,
  ShoppingBag,
  Smartphone,
  Tv,
  Utensils,
} from 'lucide-react'

const euroFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  useGrouping: 'always',
  currency: 'EUR',
})
export const formatEuros = (value) => euroFormatter.format(Number(value || 0))

const CATEGORY_ICONS = [
  [/aliment|supermerc|compra/i, ShoppingBag],
  [/restaur|comida fuera|bar/i, Utensils],
  [/transport|gasolin|combust|coche|moto/i, Fuel],
  [/ocio|caf|entreten/i, Coffee],
  [/suscrip|stream/i, Tv],
  [/salud|farmac|higiene/i, HeartPulse],
  [/ropa|calzado|vestim/i, Shirt],
  [/hogar|vivienda|alquiler|suministro/i, House],
  [/tecnolog|electr/i, Laptop],
  [/telef|m[oó]vil/i, Smartphone],
  [/educa|formaci/i, GraduationCap],
  [/mascota/i, PawPrint],
]

export function categoryIcon(name) {
  const match = CATEGORY_ICONS.find(([pattern]) =>
    pattern.test(String(name || '')),
  )
  return match ? match[1] : Receipt
}
