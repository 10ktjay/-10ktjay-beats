-- Paste into Supabase → SQL Editor → Run (idempotent).
-- Creates public.merch_items for /merch and OCC Merch Manager.
-- RLS: anyone can select rows where active = true.
-- Full access only when profiles.role is admin or owner.
-- Does NOT touch beats, vault, orders, Stripe, or service_packages.
-- Paste twin: supabase/migrations/20270109_merch_items.sql

create table if not exists public.merch_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  price numeric(10,2) not null default 0,
  image_url text,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.merch_items add column if not exists title text;
alter table public.merch_items add column if not exists price numeric(10,2) not null default 0;
alter table public.merch_items add column if not exists image_url text;
alter table public.merch_items add column if not exists description text;
alter table public.merch_items add column if not exists active boolean not null default true;
alter table public.merch_items add column if not exists created_at timestamptz not null default now();
alter table public.merch_items add column if not exists updated_at timestamptz not null default now();

create index if not exists merch_items_active_created_idx
  on public.merch_items (created_at desc)
  where active = true;

alter table public.merch_items enable row level security;

create or replace function public.is_admin_or_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role, '')) in ('admin', 'owner')
  );
$$;

revoke all on function public.is_admin_or_owner() from public;
grant execute on function public.is_admin_or_owner() to authenticated;
grant execute on function public.is_admin_or_owner() to anon;

drop policy if exists merch_items_public_select on public.merch_items;
create policy merch_items_public_select
  on public.merch_items
  for select
  to anon, authenticated
  using (active = true);

drop policy if exists merch_items_admin_all on public.merch_items;
create policy merch_items_admin_all
  on public.merch_items
  for all
  to authenticated
  using (public.is_admin_or_owner())
  with check (public.is_admin_or_owner());

grant select on public.merch_items to anon, authenticated;
grant insert, update, delete on public.merch_items to authenticated;

notify pgrst, 'reload schema';
