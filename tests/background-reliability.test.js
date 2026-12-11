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
