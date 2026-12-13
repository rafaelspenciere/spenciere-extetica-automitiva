create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','manager','employee')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.vehicle_assessments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  make text not null check (char_length(make) between 1 and 80),
  model text not null check (char_length(model) between 1 and 100),
  model_year integer check (model_year between 1950 and 2100),
  color text not null default '' check (char_length(color) <= 60),
  plate text not null default '' check (char_length(plate) <= 12),
  mileage integer check (mileage is null or mileage between 0 and 2000000),
  paint_condition text not null check (paint_condition in ('excellent','good','fair','poor','unknown')),
  interior_condition text not null check (interior_condition in ('excellent','good','fair','poor','unknown')),
  desired_service text not null check (char_length(desired_service) between 2 and 120),
  observations text not null default '' check (char_length(observations) <= 2500),
  status text not null default 'new' check (status in ('new','in_review','awaiting_info','quoted','approved','closed')),
  response text not null default '' check (char_length(response) <= 2500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  assessment_id uuid references public.vehicle_assessments(id) on delete set null,
  make text not null,
  model text not null,
  model_year integer,
  color text not null default '',
  plate text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.service_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  assessment_id uuid unique references public.vehicle_assessments(id) on delete set null,
  service_name text not null check (char_length(service_name) between 2 and 160),
  status text not null default 'scheduled' check (status in ('scheduled','received','washing','interior','polishing','finishing','ready','delivered','cancelled')),
  description text not null default '' check (char_length(description) <= 1500),
  scheduled_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders(id) on delete cascade,
  customer_id uuid not null references auth.users(id) on delete cascade,
  status text not null,
  title text not null check (char_length(title) between 2 and 120),
  details text not null default '' check (char_length(details) <= 1500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.customer_messages (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer','staff')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);

create table if not exists public.queue_settings (
  id text primary key default 'current' check (id = 'current'),
  waiting_count integer not null default 0 check (waiting_count between 0 and 1000),
  public_message text not null default '' check (char_length(public_message) <= 500),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.queue_settings (id, waiting_count, public_message)
values ('current', 0, 'Solicite uma avaliação para conhecer os próximos horários.')
on conflict (id) do nothing;

create or replace function private.has_staff_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_roles sr
    where sr.user_id = auth.uid() and sr.role = any (allowed_roles)
  );
$$;
revoke all on function private.has_staff_role(text[]) from public, anon;
grant execute on function private.has_staff_role(text[]) to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function private.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function private.create_profile_for_new_user();

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
drop trigger if exists assessments_updated_at on public.vehicle_assessments;
create trigger assessments_updated_at before update on public.vehicle_assessments
  for each row execute function private.set_updated_at();
drop trigger if exists orders_updated_at on public.service_orders;
create trigger orders_updated_at before update on public.service_orders
  for each row execute function private.set_updated_at();
drop trigger if exists queue_updated_at on public.queue_settings;
create trigger queue_updated_at before update on public.queue_settings
  for each row execute function private.set_updated_at();

alter table public.profiles enable row level security;
alter table public.staff_roles enable row level security;
alter table public.vehicle_assessments enable row level security;
alter table public.vehicles enable row level security;
alter table public.service_orders enable row level security;
alter table public.service_history enable row level security;
alter table public.customer_messages enable row level security;
alter table public.queue_settings enable row level security;

drop policy if exists profiles_read_own_or_staff on public.profiles;
create policy profiles_read_own_or_staff on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.has_staff_role(array['owner','admin','manager','employee'])));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists staff_roles_read_own_or_admin on public.staff_roles;
create policy staff_roles_read_own_or_admin on public.staff_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_staff_role(array['owner','admin'])));

drop policy if exists assessments_read_own_or_staff on public.vehicle_assessments;
create policy assessments_read_own_or_staff on public.vehicle_assessments for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.has_staff_role(array['owner','admin','manager','employee'])));
drop policy if exists assessments_submit_own on public.vehicle_assessments;
create policy assessments_submit_own on public.vehicle_assessments for insert to authenticated
  with check (customer_id = (select auth.uid()) and status = 'new');
drop policy if exists assessments_update_own_or_staff on public.vehicle_assessments;
create policy assessments_update_own_or_staff on public.vehicle_assessments for update to authenticated
  using (
    (customer_id = (select auth.uid()) and status in ('new','awaiting_info'))
    or (select private.has_staff_role(array['owner','admin','manager','employee']))
  ) with check (
    (customer_id = (select auth.uid()) and status in ('new','awaiting_info'))
    or (select private.has_staff_role(array['owner','admin','manager','employee']))
  );

drop policy if exists vehicles_read_own_or_staff on public.vehicles;
create policy vehicles_read_own_or_staff on public.vehicles for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.has_staff_role(array['owner','admin','manager','employee'])));
drop policy if exists vehicles_manage_staff on public.vehicles;
create policy vehicles_manage_staff on public.vehicles for all to authenticated
  using ((select private.has_staff_role(array['owner','admin','manager'])))
  with check ((select private.has_staff_role(array['owner','admin','manager'])));

drop policy if exists orders_read_own_or_staff on public.service_orders;
create policy orders_read_own_or_staff on public.service_orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.has_staff_role(array['owner','admin','manager','employee'])));
drop policy if exists orders_manage_staff on public.service_orders;
create policy orders_manage_staff on public.service_orders for all to authenticated
  using ((select private.has_staff_role(array['owner','admin','manager','employee'])))
  with check ((select private.has_staff_role(array['owner','admin','manager','employee'])));

drop policy if exists history_read_own_or_staff on public.service_history;
create policy history_read_own_or_staff on public.service_history for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.has_staff_role(array['owner','admin','manager','employee'])));
drop policy if exists history_insert_staff on public.service_history;
create policy history_insert_staff on public.service_history for insert to authenticated
  with check ((select private.has_staff_role(array['owner','admin','manager','employee'])) and created_by = (select auth.uid()));

drop policy if exists messages_read_own_or_staff on public.customer_messages;
create policy messages_read_own_or_staff on public.customer_messages for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.has_staff_role(array['owner','admin','manager','employee'])));
drop policy if exists messages_send_own on public.customer_messages;
create policy messages_send_own on public.customer_messages for insert to authenticated
  with check (customer_id = (select auth.uid()) and sender_id = (select auth.uid()) and sender_role = 'customer');
drop policy if exists messages_reply_staff on public.customer_messages;
create policy messages_reply_staff on public.customer_messages for insert to authenticated
  with check ((select private.has_staff_role(array['owner','admin','manager','employee'])) and sender_id = (select auth.uid()) and sender_role = 'staff');

drop policy if exists queue_read_public on public.queue_settings;
create policy queue_read_public on public.queue_settings for select to anon, authenticated using (id = 'current');
drop policy if exists queue_manage_admin on public.queue_settings;
create policy queue_manage_admin on public.queue_settings for all to authenticated
  using ((select private.has_staff_role(array['owner','admin','manager'])))
  with check ((select private.has_staff_role(array['owner','admin','manager'])));

revoke all on public.profiles, public.staff_roles, public.vehicle_assessments,
  public.vehicles, public.service_orders, public.service_history,
  public.customer_messages, public.queue_settings from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant select on public.staff_roles to authenticated;
grant select, insert, update on public.vehicle_assessments to authenticated;
grant select, insert, update on public.vehicles, public.service_orders to authenticated;
grant select, insert on public.service_history, public.customer_messages to authenticated;
grant select on public.queue_settings to anon, authenticated;
grant insert, update on public.queue_settings to authenticated;

create index if not exists vehicle_assessments_customer_created_idx
  on public.vehicle_assessments(customer_id, created_at desc);
create index if not exists service_orders_customer_created_idx
  on public.service_orders(customer_id, created_at desc);
create index if not exists service_history_order_created_idx
  on public.service_history(order_id, created_at desc);
create index if not exists customer_messages_customer_created_idx
  on public.customer_messages(customer_id, created_at desc);
