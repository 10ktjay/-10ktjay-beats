-- WEB-41: Custom promo pricing controls on promo_codes.
-- Paste in Supabase SQL Editor after deploy. Idempotent: safe to re-run.
-- Adds: discount_type, custom_price, applies_to, expires_at, max_uses, uses_count

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null default '',
  percent_off numeric(5,2),
  amount_off numeric(10,2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.promo_codes add column if not exists code text;
alter table if exists public.promo_codes add column if not exists label text not null default '';
alter table if exists public.promo_codes add column if not exists percent_off numeric(5,2);
alter table if exists public.promo_codes add column if not exists amount_off numeric(10,2);
alter table if exists public.promo_codes add column if not exists is_active boolean not null default true;
alter table if exists public.promo_codes add column if not exists created_at timestamptz not null default now();
alter table if exists public.promo_codes add column if not exists updated_at timestamptz not null default now();

-- Custom promo controls
alter table if exists public.promo_codes
  add column if not exists discount_type text not null default 'percent';

alter table if exists public.promo_codes
  add column if not exists custom_price numeric(10,2);

alter table if exists public.promo_codes
  add column if not exists applies_to jsonb not null default '["all"]'::jsonb;

alter table if exists public.promo_codes
  add column if not exists expires_at timestamptz;

alter table if exists public.promo_codes
  add column if not exists max_uses integer;

alter table if exists public.promo_codes
  add column if not exists uses_count integer not null default 0;

-- Normalize legacy nulls / empty applies_to
update public.promo_codes
set discount_type = 'percent'
where discount_type is null or btrim(discount_type) = '';

update public.promo_codes
set applies_to = '["all"]'::jsonb
where applies_to is null or applies_to = 'null'::jsonb or applies_to = '[]'::jsonb;

update public.promo_codes
set uses_count = 0
where uses_count is null;

create index if not exists promo_codes_active_idx
  on public.promo_codes (is_active, code);

create index if not exists promo_codes_expires_idx
  on public.promo_codes (expires_at)
  where expires_at is not null;

alter table public.promo_codes enable row level security;

drop policy if exists "Anyone can read active promo codes" on public.promo_codes;
create policy "Anyone can read active promo codes"
  on public.promo_codes for select
  to anon, authenticated
  using (is_active = true);

-- Owner writes use the service-role key (bypasses RLS).

notify pgrst, 'reload schema';
