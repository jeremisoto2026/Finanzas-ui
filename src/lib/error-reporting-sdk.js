// Se carga solo cuando hay VITE_SENTRY_DSN. Importa únicamente lo necesario
// para que el paquete de Sentry sea pequeño.
import {
  captureException,
  dedupeIntegration,
  globalHandlersIntegration,
  init,
  linkedErrorsIntegration,
  withScope,
} from '@sentry/browser'

export function startSentry({ dsn, environment, release, beforeSend }) {
  init({
    dsn,
    environment,
    release,
    sendDefaultPii: false,
    // Sin integraciones automáticas de rendimiento, repetición de sesión
    // ni captura de consola: solo errores no controlados.
    defaultIntegrations: false,
    integrations: [
      globalHandlersIntegration(),
      dedupeIntegration(),
      linkedErrorsIntegration(),
    ],
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    beforeSend,
  })
}

export function sendError(error, componentStack) {
  withScope((scope) => {
    if (componentStack) {
      scope.setContext('react', { componentStack: String(componentStack) })
    }
    captureException(error)
  })
}
