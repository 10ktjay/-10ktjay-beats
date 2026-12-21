-- WEB-66: Buyer-scoped custom beat prices.
-- Paste in Supabase SQL Editor after deploy. Idempotent: safe to re-run.
-- Columns: buyer_email / buyer_user_id, optional beat_id, optional license_tier,
-- custom_price_cents, expires_at, created_by, created_at.
-- Writes are service-role only (OCC APIs after requireAdminSession). Audit via app writeAuditLog.

create table if not exists public.custom_beat_prices (
  id uuid primary key default gen_random_uuid(),
  buyer_email text,
  buyer_user_id uuid references auth.users (id) on delete set null,
  beat_id text,
  license_tier text,
  custom_price_cents integer not null,
  expires_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint custom_beat_prices_buyer_required
    check (
      (buyer_email is not null and btrim(buyer_email) <> '')
      or buyer_user_id is not null
    ),
  constraint custom_beat_prices_cents_nonneg
    check (custom_price_cents >= 0),
  constraint custom_beat_prices_tier_check
    check (
      license_tier is null
      or lower(license_tier) in ('basic', 'premium', 'exclusive')
    )
);

alter table if exists public.custom_beat_prices
  add column if not exists buyer_email text;

alter table if exists public.custom_beat_prices
  add column if not exists buyer_user_id uuid;

alter table if exists public.custom_beat_prices
  add column if not exists beat_id text;

alter table if exists public.custom_beat_prices
  add column if not exists license_tier text;

alter table if exists public.custom_beat_prices
  add column if not exists custom_price_cents integer;

alter table if exists public.custom_beat_prices
  add column if not exists expires_at timestamptz;

alter table if exists public.custom_beat_prices
  add column if not exists created_by uuid;

alter table if exists public.custom_beat_prices
  add column if not exists created_at timestamptz not null default now();

-- Soft-check constraints (drop + recreate for idempotent re-runs)
alter table public.custom_beat_prices drop constraint if exists custom_beat_prices_buyer_required;
alter table public.custom_beat_prices
  add constraint custom_beat_prices_buyer_required
  check (
    (buyer_email is not null and btrim(buyer_email) <> '')
    or buyer_user_id is not null
  );

alter table public.custom_beat_prices drop constraint if exists custom_beat_prices_cents_nonneg;
alter table public.custom_beat_prices
  add constraint custom_beat_prices_cents_nonneg
  check (custom_price_cents >= 0);

alter table public.custom_beat_prices drop constraint if exists custom_beat_prices_tier_check;
alter table public.custom_beat_prices
  add constraint custom_beat_prices_tier_check
  check (
    license_tier is null
    or lower(license_tier) in ('basic', 'premium', 'exclusive')
  );

create index if not exists custom_beat_prices_buyer_email_idx
  on public.custom_beat_prices (lower(buyer_email));

create index if not exists custom_beat_prices_buyer_user_idx
  on public.custom_beat_prices (buyer_user_id);

create index if not exists custom_beat_prices_beat_idx
  on public.custom_beat_prices (beat_id);

create index if not exists custom_beat_prices_expires_idx
  on public.custom_beat_prices (expires_at)
  where expires_at is not null;

alter table public.custom_beat_prices enable row level security;

-- Buyers may read their own active overrides (storefront display). No client writes.
drop policy if exists "Buyers read own custom beat prices" on public.custom_beat_prices;
create policy "Buyers read own custom beat prices"
  on public.custom_beat_prices for select
  to authenticated
  using (
    (buyer_user_id is not null and buyer_user_id = auth.uid())
    or (
      buyer_email is not null
      and lower(btrim(buyer_email)) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

drop policy if exists "Owners read custom beat prices" on public.custom_beat_prices;
create policy "Owners read custom beat prices"
  on public.custom_beat_prices for select
  to authenticated
  using (public.is_owner() or public.has_perm('pricing_view') or public.has_perm('pricing_edit'));

-- Block all client writes — OCC APIs use service role + writeAuditLog.
drop policy if exists "Anyone insert custom beat prices" on public.custom_beat_prices;
drop policy if exists "Anyone update custom beat prices" on public.custom_beat_prices;
drop policy if exists "Anyone delete custom beat prices" on public.custom_beat_prices;
drop policy if exists "Owners insert custom beat prices" on public.custom_beat_prices;
drop policy if exists "Owners update custom beat prices" on public.custom_beat_prices;
drop policy if exists "Owners delete custom beat prices" on public.custom_beat_prices;

revoke insert, update, delete on table public.custom_beat_prices from anon, authenticated;
grant select on table public.custom_beat_prices to authenticated;
grant all on table public.custom_beat_prices to service_role;

notify pgrst, 'reload schema';
