import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildReliabilitySteps,
  recoveredNoticesText,
} from '../src/lib/background-reliability.js'

test('marks the checks Android can verify and counts what is pending', () => {
  const { steps, pendingCount } = buildReliabilitySteps(
    { notificationAccess: true, batteryUnrestricted: false },
    false,
  )
  assert.deepEqual(
    steps.map((step) => [step.id, step.done]),
    [
      ['notificaciones', true],
      ['bateria', false],
      ['autoinicio', false],
    ],
  )
  assert.equal(pendingCount, 2)
})

test('autostart only counts as done when the person confirms it', () => {
  const state = { notificationAccess: true, batteryUnrestricted: true }
  assert.equal(buildReliabilitySteps(state, false).pendingCount, 1)
  assert.equal(buildReliabilitySteps(state, true).pendingCount, 0)
  assert.equal(buildReliabilitySteps(state, true).steps[2].verifiable, false)
})

test('recovered notices text handles singular, plural and nothing', () => {
  assert.equal(recoveredNoticesText(0), '')
  assert.equal(recoveredNoticesText(1), 'Recuperamos 1 movimiento')
  assert.equal(recoveredNoticesText(3), 'Recuperamos 3 movimientos')
})

test('la bienvenida pide los cuatro permisos en orden y señala el siguiente', async () => {
  const { buildFirstRunPermissionSteps } =
    await import('../src/lib/background-reliability.js')
  const empty = buildFirstRunPermissionSteps()
  assert.deepEqual(
    empty.steps.map((step) => step.id),
    ['avisos-app', 'lectura', 'bateria', 'autoinicio'],
  )
  assert.equal(empty.next.id, 'avisos-app')
  assert.equal(empty.doneCount, 0)
  assert.equal(empty.captureReady, false)

  const denied = buildFirstRunPermissionSteps({ notificationStatus: 'denied' })
  assert.equal(denied.steps[0].action, 'Abrir ajustes')
  assert.equal(denied.steps[0].denied, true)

  const partial = buildFirstRunPermissionSteps({
    notificationStatus: 'granted',
    notificationAccess: true,
  })
  assert.equal(partial.next.id, 'bateria')
  assert.equal(partial.captureReady, true)

  const all = buildFirstRunPermissionSteps(
    {
      notificationStatus: 'granted',
      notificationAccess: true,
      batteryUnrestricted: true,
      knownAutostartScreen: true,
    },
    true,
  )
  assert.equal(all.next, null)
  assert.equal(all.doneCount, 4)
})
