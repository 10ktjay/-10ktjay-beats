-- Generic merch fulfillment: self_ship | pod | third_party.
-- Live merch_items currently has no fulfillment columns and merch_orders does not exist.
-- Adds missing columns/tables rather than assuming an earlier checkout schema.
-- Does NOT touch beats, vault, orders, Stripe, or service_packages.

alter table public.merch_items add column if not exists fulfillment_type text;
alter table public.merch_items add column if not exists fulfillment_provider text;
alter table public.merch_items add column if not exists external_sku text;
alter table public.merch_items add column if not exists fulfillment_webhook_url text;

update public.merch_items
set fulfillment_type = 'self_ship'
where fulfillment_type is null
   or fulfillment_type not in ('self_ship', 'pod', 'third_party');

alter table public.merch_items alter column fulfillment_type set default 'self_ship';
alter table public.merch_items alter column fulfillment_type set not null;

alter table public.merch_items drop constraint if exists merch_items_fulfillment_type_check;
alter table public.merch_items
  add constraint merch_items_fulfillment_type_check
  check (fulfillment_type in ('self_ship', 'pod', 'third_party'));

create table if not exists public.merch_orders (
  id uuid primary key default gen_random_uuid(),
  merch_item_id uuid references public.merch_items (id) on delete set null,
  stripe_session_id text unique,
  item_title text not null default 'Merch item',
  selected_option text,
  quantity integer not null default 1,
  amount_cents integer not null default 0,
  customer_name text,
  customer_email text,
  shipping_address jsonb,
  fulfillment_type text not null default 'self_ship',
  fulfillment_provider text,
  external_sku text,
  external_order_id text,
  fulfillment_status text not null default 'pending',
  fulfillment_error text,
  tracking_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.merch_orders add column if not exists merch_item_id uuid;
alter table public.merch_orders add column if not exists stripe_session_id text;
alter table public.merch_orders add column if not exists item_title text;
alter table public.merch_orders add column if not exists selected_option text;
alter table public.merch_orders add column if not exists quantity integer not null default 1;
alter table public.merch_orders add column if not exists amount_cents integer not null default 0;
alter table public.merch_orders add column if not exists customer_name text;
alter table public.merch_orders add column if not exists customer_email text;
alter table public.merch_orders add column if not exists shipping_address jsonb;
alter table public.merch_orders add column if not exists fulfillment_type text;
alter table public.merch_orders add column if not exists fulfillment_provider text;
alter table public.merch_orders add column if not exists external_sku text;
alter table public.merch_orders add column if not exists external_order_id text;
alter table public.merch_orders add column if not exists fulfillment_status text;
alter table public.merch_orders add column if not exists fulfillment_error text;
alter table public.merch_orders add column if not exists tracking_number text;
alter table public.merch_orders add column if not exists created_at timestamptz not null default now();
alter table public.merch_orders add column if not exists updated_at timestamptz not null default now();

update public.merch_orders
set fulfillment_type = 'self_ship'
where fulfillment_type is null
   or fulfillment_type not in ('self_ship', 'pod', 'third_party');

update public.merch_orders
set fulfillment_status = 'pending'
where fulfillment_status is null
   or fulfillment_status not in ('pending', 'sent_to_provider', 'failed', 'shipped', 'delivered');

update public.merch_orders
set item_title = 'Merch item'
where item_title is null or btrim(item_title) = '';

alter table public.merch_orders alter column fulfillment_type set default 'self_ship';
alter table public.merch_orders alter column fulfillment_type set not null;
alter table public.merch_orders alter column fulfillment_status set default 'pending';
alter table public.merch_orders alter column fulfillment_status set not null;
alter table public.merch_orders alter column item_title set default 'Merch item';
alter table public.merch_orders alter column item_title set not null;

alter table public.merch_orders drop constraint if exists merch_orders_fulfillment_type_check;
alter table public.merch_orders
  add constraint merch_orders_fulfillment_type_check
  check (fulfillment_type in ('self_ship', 'pod', 'third_party'));

alter table public.merch_orders drop constraint if exists merch_orders_fulfillment_status_check;
alter table public.merch_orders
  add constraint merch_orders_fulfillment_status_check
  check (fulfillment_status in ('pending', 'sent_to_provider', 'failed', 'shipped', 'delivered'));

alter table public.merch_orders drop constraint if exists merch_orders_quantity_positive;
alter table public.merch_orders
  add constraint merch_orders_quantity_positive check (quantity > 0);

create unique index if not exists merch_orders_stripe_session_id_uidx
  on public.merch_orders (stripe_session_id)
  where stripe_session_id is not null;

create index if not exists merch_orders_created_idx
  on public.merch_orders (created_at desc);

create index if not exists merch_orders_external_order_id_idx
  on public.merch_orders (external_order_id)
  where external_order_id is not null;

alter table public.merch_orders enable row level security;

drop policy if exists merch_orders_admin_all on public.merch_orders;
create policy merch_orders_admin_all
  on public.merch_orders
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

grant select, insert, update, delete on public.merch_orders to authenticated;
grant select, insert, update, delete on public.merch_orders to service_role;

notify pgrst, 'reload schema';
