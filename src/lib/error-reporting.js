// Aviso de errores opcional (Sentry). Solo se activa si existe VITE_SENTRY_DSN.
// El DSN es público por diseño: solo permite enviar errores, no leerlos.
//
// Privacidad: Finanzas maneja datos financieros, así que el informe se limita
// al error técnico. No se envían usuario, IP, cabeceras, cookies, rutas con
// parámetros, migas de pan (clics, consola, peticiones) ni textos de pantalla.

const AMOUNT_PATTERN =
  /-?\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?\s?€|€\s?-?\d+(?:[.,]\d{1,2})?/g
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const LONG_NUMBER_PATTERN = /\b\d{8,}\b/g
// Importes sin símbolo de moneda ("1234,56", "-12.50", "1.234,56").
const BARE_DECIMAL_PATTERN =
  /(?<![\w.:])-?\d{1,3}(?:(?:[.\s]\d{3})+|\d*)[.,]\d{1,2}\b(?![.:]\d)/g
const UUID_PATTERN =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi

export function scrubText(value) {
  if (typeof value !== 'string') return value
  return value
    .replace(EMAIL_PATTERN, '[correo]')
    .replace(UUID_PATTERN, '[id]')
    .replace(AMOUNT_PATTERN, '[importe]')
    .replace(BARE_DECIMAL_PATTERN, '[importe]')
    .replace(LONG_NUMBER_PATTERN, '[número]')
}

export function stripUrl(value) {
  if (typeof value !== 'string' || !value) return value
  try {
    const url = new URL(value)
    return `${url.origin}${url.pathname}`
  } catch {
    return value.split(/[?#]/)[0]
  }
}

// Limpia un evento de Sentry antes de enviarlo. Devuelve una copia.
export function scrubEvent(event) {
  if (!event || typeof event !== 'object') return event
  const clean = { ...event }

  delete clean.user
  delete clean.breadcrumbs
  delete clean.extra
  delete clean.server_name

  if (clean.request) {
    clean.request = clean.request.url
      ? { url: stripUrl(clean.request.url) }
      : undefined
  }

  if (clean.message) clean.message = scrubText(clean.message)

  if (clean.exception?.values) {
    clean.exception = {
      ...clean.exception,
      values: clean.exception.values.map((entry) => ({
        ...entry,
        value: scrubText(entry.value),
        stacktrace: entry.stacktrace
          ? {
              ...entry.stacktrace,
              frames: (entry.stacktrace.frames || []).map((frame) => ({
                ...frame,
                abs_path: stripUrl(frame.abs_path),
                vars: undefined,
              })),
            }
          : entry.stacktrace,
      })),
    }
  }

  return clean
}

let sentryPromise = null

export function initErrorReporting({ dsn, environment, release } = {}) {
  if (!dsn) return null
  if (sentryPromise) return sentryPromise
  sentryPromise = import('./error-reporting-sdk.js')
    .then((sdk) => {
      sdk.startSentry({
        dsn,
        environment,
        release,
        beforeSend: (event) => scrubEvent(event),
      })
      return sdk
    })
    .catch((error) => {
      console.warn('No se pudo activar el aviso de errores:', error?.message)
      sentryPromise = null
      return null
    })
  return sentryPromise
}

export function reportError(error, componentStack) {
  if (!sentryPromise) return
  sentryPromise.then((sdk) => {
    if (sdk) sdk.sendError(error, componentStack)
  })
}
