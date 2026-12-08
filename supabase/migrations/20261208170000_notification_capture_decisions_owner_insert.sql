-- notification-capture-sync runs with the user's JWT (no service role), so it can only
-- log its privacy-safe decision telemetry if the owner may insert their own rows.
-- Only the telemetry columns can be written on insert; review outcomes stay
-- update-only and nothing outside the user's own rows is reachable.

drop policy if exists notification_capture_decisions_owner_insert
  on public.notification_capture_decisions;

create policy notification_capture_decisions_owner_insert
  on public.notification_capture_decisions
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and expires_at <= now() + interval '91 days'
  );

-- Reset privileges to exactly what the app needs (Preview had broader grants added by hand).
revoke all on public.notification_capture_decisions from anon, public, authenticated;

grant select (id, user_id, capture_fingerprint, expires_at)
  on public.notification_capture_decisions to authenticated;
grant update (final_direction, final_category, discarded, resolved_at)
  on public.notification_capture_decisions to authenticated;
grant insert (
  user_id,
  capture_fingerprint,
  capture_kind,
  decision_source,
  regex_direction,
  ai_direction,
  ai_confidence,
  ai_disagreed,
  ai_model,
  ai_latency_ms,
  ai_failed,
  expires_at
) on public.notification_capture_decisions to authenticated;
grant all on public.notification_capture_decisions to service_role;
