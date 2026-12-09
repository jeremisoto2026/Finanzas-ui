import test from 'node:test'
import assert from 'node:assert/strict'
import { reservationGoalProgress } from '../src/lib/reservation-goals.js'

test('sin meta no hay progreso', () => {
  assert.equal(reservationGoalProgress({ amount: 100, goalAmount: null }), null)
})

test('calcula porcentaje, lo que falta y el ahorro mensual en céntimos', () => {
  const result = reservationGoalProgress({
    amount: 300,
    goalAmount: 1200,
    goalDate: '2027-06-30',
    today: '2026-12-07',
  })
  assert.equal(result.percent, 25)
  assert.equal(result.remainingCents, 90000)
  // De diciembre a junio, ambos incluidos: 7 meses.
  assert.equal(result.monthlyCents, Math.ceil(90000 / 7))
  assert.equal(result.reached, false)
})

test('marca la meta alcanzada y la fecha vencida', () => {
  assert.equal(
    reservationGoalProgress({ amount: 500, goalAmount: 400 }).reached,
    true,
  )
  const late = reservationGoalProgress({
    amount: 100,
    goalAmount: 400,
    goalDate: '2026-11-01',
    today: '2026-12-07',
  })
  assert.equal(late.overdue, true)
  assert.equal(late.monthlyCents, null)
})

test('guarda la meta con la función de la base de datos', async () => {
  const { saveReservationGoal } =
    await import('../src/lib/reservation-goals.js')
  const calls = []
  const supabase = {
    rpc: async (name, args) => {
      calls.push({ name, args })
      return {
        data: [{ id: 'r1', goal_amount: '1500.00', goal_date: null }],
        error: null,
      }
    },
  }
  const saved = await saveReservationGoal(supabase, {
    id: 'r1',
    goalAmount: 1500,
    goalDate: '',
  })
  assert.deepEqual(calls[0], {
    name: 'set_reservation_goal',
    args: { p_reservation_id: 'r1', p_goal_amount: 1500, p_goal_date: null },
  })
  assert.deepEqual(saved, { goalAmount: 1500, goalDate: null })

  const failing = {
    rpc: async () => ({
      data: null,
      error: { message: 'No se encontró esa reserva.' },
    }),
  }
  await assert.rejects(
    saveReservationGoal(failing, { id: 'x', goalAmount: null }),
    /No se encontró esa reserva/,
  )
})
