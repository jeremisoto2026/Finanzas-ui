// Pasos para que la detección de avisos bancarios siga activa con Finanzas
// cerrada. Android permite comprobar el acceso a notificaciones y la batería;
// el inicio automático es un ajuste propio de cada marca que no se puede leer,
// así que se marca como hecho cuando la persona lo confirma.

export const AUTOSTART_CONFIRMED_KEY = 'finanzas:autoinicio-confirmado'

export function buildReliabilitySteps(state = {}, autostartConfirmed = false) {
  const steps = [
    {
      id: 'notificaciones',
      title: 'Acceso a notificaciones',
      done: state.notificationAccess === true,
      verifiable: true,
      pendingText: 'Sin él, Finanzas no puede leer los avisos del banco.',
      doneText: 'Comprobado',
      action: 'Activar',
    },
    {
      id: 'bateria',
      title: 'Batería sin restricciones',
      done: state.batteryUnrestricted === true,
      verifiable: true,
      pendingText: 'Evita que Android pare la lectura para ahorrar batería.',
      doneText: 'Comprobado',
      action: 'Permitir',
    },
    {
      id: 'autoinicio',
      title: 'Inicio automático',
      done: autostartConfirmed === true,
      verifiable: false,
      pendingText: state.knownAutostartScreen
        ? 'Permite que Finanzas vuelva a escuchar aunque la cierres.'
        : 'Si tu móvil lo tiene, actívalo en los ajustes de Finanzas.',
      doneText: 'Lo marcaste como activado',
      action: 'Abrir',
    },
  ]
  return {
    steps,
    pendingCount: steps.filter((step) => !step.done).length,
  }
}

export function recoveredNoticesText(count) {
  const n = Number(count) || 0
  if (n <= 0) return ''
  return n === 1 ? 'Recuperamos 1 movimiento' : `Recuperamos ${n} movimientos`
}

/**
 * Los cuatro permisos de la bienvenida de Android, en el orden en que se piden:
 * notificaciones propias, lectura de avisos, batería e inicio automático.
 * `state` mezcla lo que devuelve getBackgroundReliability con el estado del
 * permiso de notificaciones ('granted' | 'denied' | 'prompt'…).
 */
export function buildFirstRunPermissionSteps(
  state = {},
  autostartConfirmed = false,
) {
  const notificationStatus = state.notificationStatus || 'prompt'
  const steps = [
    {
      id: 'avisos-app',
      title: 'Notificaciones de Finanzas',
      text: 'Para avisarte de pagos, cuotas y movimientos por revisar.',
      done: notificationStatus === 'granted',
      denied: notificationStatus === 'denied',
      action: notificationStatus === 'denied' ? 'Abrir ajustes' : 'Permitir',
    },
    {
      id: 'lectura',
      title: 'Leer los avisos del banco',
      text: 'Finanzas lee solo las notificaciones de los bancos que elijas para preparar tus movimientos. Nada se registra sin tu confirmación.',
      done: state.notificationAccess === true,
      action: 'Activar',
    },
    {
      id: 'bateria',
      title: 'Batería sin restricciones',
      text: 'Evita que Android pare la lectura de avisos para ahorrar batería.',
      done: state.batteryUnrestricted === true,
      action: 'Permitir',
    },
    {
      id: 'autoinicio',
      title: 'Inicio automático',
      text: state.knownAutostartScreen
        ? 'Permite que Finanzas vuelva a escuchar aunque la cierres o reinicies el móvil.'
        : 'Si tu móvil tiene «Inicio automático», actívalo para Finanzas en sus ajustes.',
      done: autostartConfirmed === true,
      manual: true,
      action: 'Abrir',
    },
  ]
  const next = steps.find((step) => !step.done) || null
  return {
    steps,
    next,
    doneCount: steps.filter((step) => step.done).length,
    captureReady: steps[1].done,
  }
}
