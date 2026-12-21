-- WEB-28: subscribers table for OCC newsletter broadcast (service-role only)

create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  offer text,
  unsubscribed boolean not null default false,
  unsubscribed_at timestamptz,
  unsubscribe_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.subscribers add column if not exists offer text;
alter table if exists public.subscribers add column if not exists unsubscribed boolean not null default false;
alter table if exists public.subscribers add column if not exists unsubscribed_at timestamptz;
alter table if exists public.subscribers add column if not exists unsubscribe_token uuid not null default gen_random_uuid();
alter table if exists public.subscribers add column if not exists created_at timestamptz not null default now();
alter table if exists public.subscribers add column if not exists updated_at timestamptz not null default now();

create unique index if not exists subscribers_email_uidx
  on public.subscribers (email);

create unique index if not exists subscribers_unsubscribe_token_uidx
  on public.subscribers (unsubscribe_token);

create index if not exists subscribers_active_idx
  on public.subscribers (created_at desc)
  where unsubscribed = false;

alter table public.subscribers enable row level security;

notify pgrst, 'reload schema';
