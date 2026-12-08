-- Rendimiento: las políticas de fcm_push_tokens evaluaban auth.uid() por cada fila.
-- Se reescriben con (select auth.uid()) para que Postgres lo calcule una sola vez
-- por consulta. La regla de acceso es idéntica: cada usuario solo ve, crea,
-- modifica y borra sus propios tokens. No se cambian nombres, roles ni permisos.

alter policy "Users can view their own FCM tokens"
  on public.fcm_push_tokens
  using ((select auth.uid()) = user_id);

alter policy "Users can register their own FCM tokens"
  on public.fcm_push_tokens
  with check ((select auth.uid()) = user_id);

alter policy "Users can update their own FCM tokens"
  on public.fcm_push_tokens
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Users can remove their own FCM tokens"
  on public.fcm_push_tokens
  using ((select auth.uid()) = user_id);
