-- Customers can create an assessment and read their own records, but only staff
-- may modify an assessment after submission. This prevents customers from
-- changing workflow status or staff response through direct API calls.
drop policy if exists assessments_update_own_or_staff on public.vehicle_assessments;

create policy assessments_update_staff
  on public.vehicle_assessments
  for update
  to authenticated
  using ((select private.has_staff_role(array['owner','admin','manager','employee'])))
  with check ((select private.has_staff_role(array['owner','admin','manager','employee'])));
