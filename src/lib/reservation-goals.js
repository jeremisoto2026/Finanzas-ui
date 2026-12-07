import { toCents } from './finance-core.js'

function monthsUntil(fromDate, toDate) {
  const [fy, fm, fd] = fromDate.split('-').map(Number)
  const [ty, tm, td] = toDate.split('-').map(Number)
  let months = (ty - fy) * 12 + (tm - fm)
  if (td >= fd) months += 1
  return Math.max(months, 1)
}

/**
 * Progreso de una meta de ahorro de una reserva, en céntimos enteros.
 * Si hay fecha objetivo, calcula cuánto ahorrar al mes para llegar a tiempo.
 */
export function reservationGoalProgress({
  amount,
  goalAmount,
  goalDate,
  today,
}) {
  const goalCents = toCents(goalAmount || 0)
  if (!(goalCents > 0)) return null
  const savedCents = Math.max(toCents(amount || 0), 0)
  const remainingCents = Math.max(goalCents - savedCents, 0)
  const percent = Math.min(Math.floor((savedCents * 100) / goalCents), 100)
  let monthlyCents = null
  let overdue = false
  if (goalDate && remainingCents > 0 && today) {
    if (goalDate < today) overdue = true
    else monthlyCents = Math.ceil(remainingCents / monthsUntil(today, goalDate))
  }
  return {
    goalCents,
    savedCents,
    remainingCents,
    percent,
    reached: remainingCents === 0,
    monthlyCents,
    overdue,
  }
}

/**
 * Guarda la meta de una reserva con la función set_reservation_goal (RLS del usuario).
 * Devuelve { goalAmount, goalDate } tal como quedaron guardados.
 */
export async function saveReservationGoal(
  supabase,
  { id, goalAmount, goalDate },
) {
  const { data, error } = await supabase.rpc('set_reservation_goal', {
    p_reservation_id: id,
    p_goal_amount: goalAmount ?? null,
    p_goal_date: goalDate || null,
  })
  if (error) throw new Error(error.message || 'No se pudo guardar la meta.')
  const row = Array.isArray(data) ? data[0] : data
  return {
    goalAmount: row?.goal_amount == null ? null : Number(row.goal_amount),
    goalDate: row?.goal_date || null,
  }
}
