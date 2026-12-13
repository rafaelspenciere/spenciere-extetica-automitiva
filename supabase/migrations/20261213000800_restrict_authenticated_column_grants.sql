-- Minimize the fields an authenticated browser session can modify.
revoke update on public.vehicle_assessments from authenticated;
grant update (status, response) on public.vehicle_assessments to authenticated;

revoke update on public.service_orders from authenticated;
grant update (status) on public.service_orders to authenticated;

revoke update on public.vehicles from authenticated;

revoke insert on public.queue_settings from authenticated;
grant insert (id, waiting_count, public_message, updated_by)
  on public.queue_settings to authenticated;
revoke update on public.queue_settings from authenticated;
grant update (waiting_count, public_message, updated_by)
  on public.queue_settings to authenticated;

-- These routines are only executed by table triggers; they must not be
-- directly callable through an exposed PostgREST RPC endpoint.
revoke all on function private.set_updated_at()
  from public, anon, authenticated;
revoke all on function private.create_profile_for_new_user()
  from public, anon, authenticated;
