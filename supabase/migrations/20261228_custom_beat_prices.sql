-- WEB-66: Buyer-scoped custom_beat_prices (see PASTE_CUSTOM_BEAT_PRICES.sql)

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

revoke insert, update, delete on table public.custom_beat_prices from anon, authenticated;
grant select on table public.custom_beat_prices to authenticated;
grant all on table public.custom_beat_prices to service_role;
