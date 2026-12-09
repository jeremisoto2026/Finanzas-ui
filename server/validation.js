export const MAX_MONEY_AMOUNT = 999999999999.99
export const MAX_MONEY_CENTS = 99999999999999

export class ApiValidationError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ApiValidationError'
    this.statusCode = 400
  }
}

export function validateText(value, options = {}) {
  const {
    field = 'El campo',
    required = false,
    maxLength = 180,
    allowEmpty = !required,
  } = options

  if (value === undefined || value === null) {
    if (required) throw new ApiValidationError(`${field} es obligatorio.`)
    return null
  }
  if (typeof value !== 'string') {
    throw new ApiValidationError(`${field} debe ser un texto válido.`)
  }

  const text = value.normalize('NFKC').trim().replace(/\s+/g, ' ')
  if (!text && required) throw new ApiValidationError(`${field} es obligatorio.`)
  if (!text && !allowEmpty) throw new ApiValidationError(`${field} no puede estar vacío.`)
  if (text.length > maxLength) {
    throw new ApiValidationError(`${field} no puede superar ${maxLength} caracteres.`)
  }
  return text || null
}

export function validateMoney(value, options = {}) {
  const { field = 'El importe', allowZero = false, allowNegative = false, max = MAX_MONEY_AMOUNT } = options
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw new ApiValidationError(`${field} debe ser un número válido.`)
  }
  if (typeof value === 'string' && !value.trim()) {
    throw new ApiValidationError(`${field} debe ser un número válido.`)
  }

  const amount = Number(value)
  if (!Number.isFinite(amount) || (allowNegative ? amount < -max : allowZero ? amount < 0 : amount <= 0) || amount > max) {
    throw new ApiValidationError(`${field} debe estar entre ${allowNegative ? 'menos ' + max.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : allowZero ? 'cero' : 'un céntimo'} y ${max.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €.`)
  }
  const cents = Math.round((amount + Number.EPSILON) * 100)
  if (!Number.isSafeInteger(cents) || Math.abs(amount - cents / 100) > 0.000001) {
    throw new ApiValidationError(`${field} no puede tener más de dos decimales.`)
  }
  return cents / 100
}

export function validateDateOnly(value, options = {}) {
  const { field = 'La fecha', required = true } = options
  if ((value === undefined || value === null || value === '') && !required) return null
  if (typeof value !== 'string') throw new ApiValidationError(`${field} no es válida.`)
  const text = value.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new ApiValidationError(`${field} no es válida.`)
  const parsed = new Date(`${text}T00:00:00.000Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new ApiValidationError(`${field} no es válida.`)
  }
  return text
}

export function validateEnum(value, allowedValues, options = {}) {
  const { field = 'El valor', required = true, defaultValue = null } = options
  if ((value === undefined || value === null || value === '') && !required) return defaultValue
  if (typeof value !== 'string' || !allowedValues.includes(value)) {
    throw new ApiValidationError(`${field} no es válido.`)
  }
  return value
}

export function validateIdempotencyKey(value, options = {}) {
  const { required = false, maxLength = 128 } = options
  const key = validateText(value, { field: 'La clave de operación', required, maxLength })
  if (key && !/^[\p{L}\p{N}._:-]+$/u.test(key)) {
    throw new ApiValidationError('La clave de operación contiene caracteres no válidos.')
  }
  return key
}

const FREQUENCY_ALIASES = {
  mensual: 'monthly',
  mensualidad: 'monthly',
  monthly: 'monthly',
  quincenal: 'biweekly',
  biweekly: 'biweekly',
  semanal: 'weekly',
  weekly: 'weekly',
  trimestral: 'quarterly',
  quarterly: 'quarterly',
  anual: 'yearly',
  annual: 'yearly',
  yearly: 'yearly',
  personalizado: 'custom',
  custom: 'custom',
}

export function validateFrequency(value, options = {}) {
  const {
    field = 'La frecuencia',
    allowed = ['monthly', 'biweekly', 'weekly', 'quarterly', 'yearly', 'custom'],
    defaultValue = 'monthly',
  } = options
  const raw = value === undefined || value === null || value === ''
    ? defaultValue
    : typeof value === 'string'
      ? value.trim().toLowerCase()
      : null
  const frequency = raw ? FREQUENCY_ALIASES[raw] : null
  if (!frequency || !allowed.includes(frequency)) {
    throw new ApiValidationError(`${field} no es válida.`)
  }
  return frequency
}

const TAG_PATTERN = /^[a-z0-9ñáéíóúü][a-z0-9ñáéíóúü_-]{0,39}$/

/** Etiquetas de un movimiento: lista de hasta 10 textos válidos, sin repetir. */
export function validateTags(value, options = {}) {
  const { field = 'Las etiquetas' } = options
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw new ApiValidationError(`${field} deben ser una lista.`)
  }
  const tags = []
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new ApiValidationError(`${field} deben ser textos.`)
    }
    const tag = item.normalize('NFC').trim().replace(/^#+/, '').toLocaleLowerCase('es')
    if (!TAG_PATTERN.test(tag)) {
      throw new ApiValidationError(
        `La etiqueta «${tag.slice(0, 40)}» no es válida: usa letras, números y guiones (máximo 40).`,
      )
    }
    if (!tags.includes(tag)) tags.push(tag)
  }
  if (tags.length > 10) {
    throw new ApiValidationError(`${field} no pueden ser más de 10.`)
  }
  return tags
}
