drop policy if exists messages_send_own on public.customer_messages;
drop policy if exists messages_reply_staff on public.customer_messages;
create policy messages_insert_own_or_staff on public.customer_messages for insert to authenticated
  with check (
    (customer_id = (select auth.uid()) and sender_id = (select auth.uid()) and sender_role = 'customer')
    or ((select private.has_staff_role(array['owner','admin','manager','employee']))
      and sender_id = (select auth.uid()) and sender_role = 'staff')
  );

drop policy if exists queue_manage_admin on public.queue_settings;
create policy queue_insert_admin on public.queue_settings for insert to authenticated
  with check ((select private.has_staff_role(array['owner','admin','manager'])));
create policy queue_update_admin on public.queue_settings for update to authenticated
  using ((select private.has_staff_role(array['owner','admin','manager'])))
  with check ((select private.has_staff_role(array['owner','admin','manager'])));

drop policy if exists orders_manage_staff on public.service_orders;
create policy orders_insert_staff on public.service_orders for insert to authenticated
  with check ((select private.has_staff_role(array['owner','admin','manager','employee'])));
create policy orders_update_staff on public.service_orders for update to authenticated
  using ((select private.has_staff_role(array['owner','admin','manager','employee'])))
  with check ((select private.has_staff_role(array['owner','admin','manager','employee'])));

drop policy if exists vehicles_manage_staff on public.vehicles;
create policy vehicles_insert_staff on public.vehicles for insert to authenticated
  with check ((select private.has_staff_role(array['owner','admin','manager'])));
create policy vehicles_update_staff on public.vehicles for update to authenticated
  using ((select private.has_staff_role(array['owner','admin','manager'])))
  with check ((select private.has_staff_role(array['owner','admin','manager'])));
