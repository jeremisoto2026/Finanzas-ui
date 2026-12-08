-- Guarda la meta de ahorro (opcional) de una reserva del propio usuario.
-- security invoker: se aplica RLS de reservations; solo cambia goal_amount y goal_date.
create or replace function public.set_reservation_goal(
  p_reservation_id uuid,
  p_goal_amount numeric,
  p_goal_date date
)
returns table (id uuid, goal_amount numeric, goal_date date)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Debes iniciar sesión para gestionar reservas.';
  end if;
  if p_goal_amount is not null and (
    p_goal_amount <= 0 or p_goal_amount > 999999999999.99
    or p_goal_amount <> round(p_goal_amount, 2)
  ) then
    raise exception 'La meta de ahorro debe ser mayor que cero y tener como máximo dos decimales.';
  end if;

  return query
  update public.reservations r
  set goal_amount = p_goal_amount,
      goal_date = p_goal_date,
      updated_at = now()
  where r.id = p_reservation_id
    and r.user_id = v_user_id
    and r.status <> 'consumed'
  returning r.id, r.goal_amount, r.goal_date;

  if not found then
    raise exception 'No se encontró esa reserva.';
  end if;
end;
$$;

revoke all on function public.set_reservation_goal(uuid, numeric, date) from public, anon;
grant execute on function public.set_reservation_goal(uuid, numeric, date) to authenticated;
