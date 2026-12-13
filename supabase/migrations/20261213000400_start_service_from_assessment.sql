create or replace function public.start_service_from_assessment(
  p_assessment_id uuid,
  p_service_name text,
  p_scheduled_at date default null,
  p_description text default ''
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  a public.vehicle_assessments%rowtype;
  v_id uuid;
  order_id uuid;
  actor uuid := auth.uid();
begin
  if actor is null or not private.has_staff_role(array['owner','admin','manager']) then
    raise exception 'Acesso restrito a administradores e gerentes.' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_service_name, ''))) < 2 or char_length(trim(p_service_name)) > 160 then
    raise exception 'Informe um serviço válido.' using errcode = '22023';
  end if;

  select * into a from public.vehicle_assessments
  where id = p_assessment_id for update;
  if not found then raise exception 'Avaliação não encontrada.' using errcode = 'P0002'; end if;

  select id into order_id from public.service_orders where assessment_id = a.id;
  if order_id is not null then return order_id; end if;

  insert into public.vehicles (customer_id, assessment_id, make, model, model_year, color, plate)
  values (a.customer_id, a.id, a.make, a.model, a.model_year, a.color, a.plate)
  returning id into v_id;

  insert into public.service_orders (customer_id, vehicle_id, assessment_id, service_name, status, description, scheduled_at)
  values (a.customer_id, v_id, a.id, trim(p_service_name), 'scheduled', left(coalesce(p_description, ''), 1500), p_scheduled_at)
  returning id into order_id;

  insert into public.service_history (order_id, customer_id, status, title, details, created_by)
  values (order_id, a.customer_id, 'scheduled', 'Serviço agendado', left(coalesce(p_description, 'A equipe iniciou o acompanhamento do serviço.'), 1500), actor);

  update public.vehicle_assessments set status = 'approved' where id = a.id;
  return order_id;
end;
$$;

revoke all on function public.start_service_from_assessment(uuid, text, date, text) from public, anon;
grant execute on function public.start_service_from_assessment(uuid, text, date, text) to authenticated;
