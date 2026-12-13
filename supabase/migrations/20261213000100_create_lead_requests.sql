create extension if not exists pgcrypto;

create table if not exists public.lead_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  phone text not null check (char_length(phone) between 10 and 24),
  vehicle text not null check (char_length(vehicle) between 2 and 120),
  service text not null check (char_length(service) between 2 and 120),
  message text not null default '' check (char_length(message) <= 2000),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);

alter table public.lead_requests enable row level security;
revoke all on public.lead_requests from anon, authenticated;
grant all on public.lead_requests to service_role;

create index if not exists lead_requests_created_at_idx
  on public.lead_requests (created_at desc);
