-- WEB-43: Optional sale_price_override on service_packages (Manage Packages).
-- Paste in Supabase SQL Editor after deploy. Idempotent: safe to re-run.
-- null = no override (use Master Sale % / fixed when selected).
-- 0.00 = Free when override is set.

create table if not exists public.service_packages (
  id text primary key,
  category text not null default 'mix',
  name text not null default '',
  summary text not null default '',
  includes jsonb not null default '[]'::jsonb,
  price numeric(10,2) not null default 0,
  days integer not null default 1,
  days_max integer,
  rush numeric(10,2) not null default 0,
  is_popular boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table if exists public.service_packages
  add column if not exists sale_price_override numeric(10,2);

comment on column public.service_packages.sale_price_override is
  'Optional absolute sale price (dollars). null = unset; 0 = free. Live on storefront + booking quote.';
