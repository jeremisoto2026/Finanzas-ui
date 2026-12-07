export const DEFAULT_EXPENSE_CATEGORY_DEFINITIONS = [
  {
    name: 'Vivienda',
    direction: 'expense',
    iconKey: 'house',
    colorHex: '#60a5fa',
  },
  {
    name: 'Alimentación',
    direction: 'expense',
    iconKey: 'shopping-basket',
    colorHex: '#34d399',
  },
  {
    name: 'Transporte',
    direction: 'expense',
    iconKey: 'car-front',
    colorHex: '#fbbf24',
  },
  {
    name: 'Salud',
    direction: 'expense',
    iconKey: 'heart-pulse',
    colorHex: '#f472b6',
  },
  {
    name: 'Educación',
    direction: 'expense',
    iconKey: 'graduation-cap',
    colorHex: '#a78bfa',
  },
  {
    name: 'Ropa y calzado',
    direction: 'expense',
    iconKey: 'shirt',
    colorHex: '#fb923c',
  },
  {
    name: 'Restaurantes',
    direction: 'expense',
    iconKey: 'utensils',
    colorHex: '#f59e0b',
  },
  {
    name: 'Ocio',
    direction: 'expense',
    iconKey: 'gamepad-2',
    colorHex: '#c084fc',
  },
  {
    name: 'Suministros',
    direction: 'expense',
    iconKey: 'zap',
    colorHex: '#facc15',
  },
  {
    name: 'Telefonía e Internet',
    direction: 'expense',
    iconKey: 'smartphone',
    colorHex: '#38bdf8',
  },
  {
    name: 'Suscripciones',
    direction: 'expense',
    iconKey: 'repeat',
    colorHex: '#2dd4bf',
  },
  {
    name: 'Seguros',
    direction: 'expense',
    iconKey: 'shield-check',
    colorHex: '#818cf8',
  },
  {
    name: 'Finanzas y deudas',
    direction: 'expense',
    iconKey: 'wallet',
    colorHex: '#f87171',
  },
  {
    name: 'Cuidado personal',
    direction: 'expense',
    iconKey: 'user-round',
    colorHex: '#a3a3a3',
  },
  {
    name: 'Viajes',
    direction: 'expense',
    iconKey: 'plane',
    colorHex: '#60a5fa',
  },
  {
    name: 'Mascotas',
    direction: 'expense',
    iconKey: 'paw-print',
    colorHex: '#d97706',
  },
  {
    name: 'Impuestos y tasas',
    direction: 'expense',
    iconKey: 'receipt',
    colorHex: '#94a3b8',
  },
  {
    name: 'Otros gastos',
    direction: 'expense',
    iconKey: 'package',
    colorHex: '#64748b',
  },
]
export const DEFAULT_INCOME_CATEGORY_DEFINITIONS = [
  {
    name: 'Nómina',
    direction: 'income',
    iconKey: 'briefcase',
    colorHex: '#22c55e',
  },
  {
    name: 'Trabajo autónomo',
    direction: 'income',
    iconKey: 'briefcase',
    colorHex: '#10b981',
  },
  {
    name: 'Trabajos puntuales',
    direction: 'income',
    iconKey: 'calendar-clock',
    colorHex: '#34d399',
  },
  {
    name: 'Propinas',
    direction: 'income',
    iconKey: 'hand-coins',
    colorHex: '#fbbf24',
  },
  {
    name: 'Prestaciones y ayudas',
    direction: 'income',
    iconKey: 'hand-heart',
    colorHex: '#60a5fa',
  },
  {
    name: 'Alquileres recibidos',
    direction: 'income',
    iconKey: 'house',
    colorHex: '#818cf8',
  },
  { name: 'Ventas', direction: 'income', iconKey: 'tag', colorHex: '#a78bfa' },
  {
    name: 'Cobros de préstamos',
    direction: 'income',
    iconKey: 'hand-coins',
    colorHex: '#fb923c',
  },
  {
    name: 'Reembolsos y devoluciones',
    direction: 'income',
    iconKey: 'refresh-ccw',
    colorHex: '#2dd4bf',
  },
  {
    name: 'Regalos recibidos',
    direction: 'income',
    iconKey: 'gift',
    colorHex: '#f472b6',
  },
  {
    name: 'Intereses y dividendos',
    direction: 'income',
    iconKey: 'trending-up',
    colorHex: '#38bdf8',
  },
  {
    name: 'Otros ingresos',
    direction: 'income',
    iconKey: 'plus-circle',
    colorHex: '#94a3b8',
  },
]
export const DEFAULT_CATEGORY_CATALOG = [
  ...DEFAULT_EXPENSE_CATEGORY_DEFINITIONS,
  ...DEFAULT_INCOME_CATEGORY_DEFINITIONS,
]
export const DEFAULT_EXPENSE_CATEGORIES =
  DEFAULT_EXPENSE_CATEGORY_DEFINITIONS.map(({ name }) => name)
export const DEFAULT_INCOME_CATEGORIES =
  DEFAULT_INCOME_CATEGORY_DEFINITIONS.map(({ name }) => name)
