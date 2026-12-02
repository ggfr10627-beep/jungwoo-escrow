create table if not exists public.service_records (
  id uuid primary key default gen_random_uuid(),
  source_ticket_id text not null unique,
  service text not null check (service in ('시측','대판','대필','댈현','커미션','카톡')),
  subtype text,
  discord_user_id text not null,
  admin_discord_id text,
  price_won integer not null default 0 check (price_won >= 0),
  status text not null default 'completed',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists service_records_service_completed_idx
  on public.service_records (service, completed_at desc);
create index if not exists service_records_discord_user_idx
  on public.service_records (discord_user_id, completed_at desc);

alter table public.service_records enable row level security;
