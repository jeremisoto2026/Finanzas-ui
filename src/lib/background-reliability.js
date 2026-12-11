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
