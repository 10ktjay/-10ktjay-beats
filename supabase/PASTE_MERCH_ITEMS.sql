-- Paste into Supabase → SQL Editor → Run (idempotent).
-- Creates or upgrades public.merch_items for /merch and OCC Merch Manager.
-- Safe if the earlier table (price numeric, no sale/sizes) was already pasted.
-- RLS: anyone can select rows where active = true.
-- Full access only when profiles.role is admin or owner.
-- Does NOT touch beats, vault, orders, Stripe, or service_packages.
-- Paste twin: supabase/migrations/20270110_merch_items_sale_sizes.sql

create table if not exists public.merch_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  price_cents integer not null default 0,
  sale_price_cents integer,
  on_sale boolean not null default false,
  image_url text,
  sizes text[] not null default array['S','M','L','XL']::text[],
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.merch_items add column if not exists title text;
alter table public.merch_items add column if not exists description text;
alter table public.merch_items add column if not exists price_cents integer not null default 0;
alter table public.merch_items add column if not exists sale_price_cents integer;
alter table public.merch_items add column if not exists on_sale boolean not null default false;
alter table public.merch_items add column if not exists image_url text;
alter table public.merch_items add column if not exists sizes text[] not null default array['S','M','L','XL']::text[];
alter table public.merch_items add column if not exists active boolean not null default true;
alter table public.merch_items add column if not exists sort_order integer not null default 0;
alter table public.merch_items add column if not exists created_at timestamptz not null default now();
alter table public.merch_items add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'merch_items'
      and column_name = 'price'
  ) then
    execute $sql$
      update public.merch_items
      set price_cents = greatest(0, round(coalesce(price, 0) * 100)::integer)
      where price_cents = 0
        and coalesce(price, 0) <> 0
    $sql$;
    alter table public.merch_items alter column price drop not null;
    alter table public.merch_items alter column price set default 0;
  end if;
end $$;

update public.merch_items
set title = 'Merch item'
where title is null or btrim(title) = '';

alter table public.merch_items alter column title set not null;

update public.merch_items
set sizes = array['S','M','L','XL']::text[]
where sizes is null or cardinality(sizes) = 0;

alter table public.merch_items alter column sizes set default array['S','M','L','XL']::text[];
alter table public.merch_items alter column sizes set not null;

alter table public.merch_items drop constraint if exists merch_items_price_cents_nonneg;
alter table public.merch_items
  add constraint merch_items_price_cents_nonneg check (price_cents >= 0);

alter table public.merch_items drop constraint if exists merch_items_sale_price_cents_nonneg;
alter table public.merch_items
  add constraint merch_items_sale_price_cents_nonneg
  check (sale_price_cents is null or sale_price_cents >= 0);

create index if not exists merch_items_active_sort_idx
  on public.merch_items (sort_order asc, created_at desc)
  where active = true;

create index if not exists merch_items_sort_created_idx
  on public.merch_items (sort_order asc, created_at desc);

alter table public.merch_items enable row level security;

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
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role, '')) in ('admin', 'owner')
    )
  )
  with check (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and lower(coalesce(p.role, '')) in ('admin', 'owner')
    )
  );

grant select on public.merch_items to anon, authenticated;
grant select, insert, update, delete on public.merch_items to authenticated;
grant select, insert, update, delete on public.merch_items to service_role;

notify pgrst, 'reload schema';
