-- =============================================================================
-- Tip Jar / Donations (paste into Supabase → SQL Editor → Run)
-- Idempotent. Safe to re-run.
-- Creates public.donations + tip_jar defaults in site_settings.settings JSON.
-- =============================================================================

create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  amount_cents integer not null check (amount_cents >= 100),
  donor_name text not null default 'Anonymous',
  message text,
  shoutout_public boolean not null default false,
  shoutout_hidden boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'refunded')),
  stripe_session_id text unique,
  stripe_payment_intent text,
  email text,
  user_id uuid,
  source text not null default 'modal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists donations_status_created_idx
  on public.donations (status, created_at desc);

create index if not exists donations_shoutout_idx
  on public.donations (shoutout_public, shoutout_hidden, created_at desc)
  where status = 'paid';

alter table public.donations enable row level security;

-- Public can read paid, non-hidden shoutouts only (name + message + amount).
drop policy if exists "Anyone can read public tip shoutouts" on public.donations;
create policy "Anyone can read public tip shoutouts"
  on public.donations for select
  to anon, authenticated
  using (
    status = 'paid'
    and shoutout_public = true
    and shoutout_hidden = false
  );

-- Writes go through service-role API / Stripe webhook (no client insert/update).

create table if not exists public.site_settings (
  id text primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings"
  on public.site_settings for select
  to anon, authenticated
  using (true);

insert into public.site_settings (id, settings, updated_at)
values (
  'main',
  jsonb_build_object(
    'tip_jar',
    jsonb_build_object(
      'enabled', true,
      'presets', jsonb_build_array(5, 10, 25, 50),
      'cta', 'Send a Tip',
      'min_custom', 1
    )
  ),
  now()
)
on conflict (id) do update
set
  settings = coalesce(public.site_settings.settings, '{}'::jsonb)
    || case
      when public.site_settings.settings ? 'tip_jar' then '{}'::jsonb
      else jsonb_build_object(
        'tip_jar',
        jsonb_build_object(
          'enabled', true,
          'presets', jsonb_build_array(5, 10, 25, 50),
          'cta', 'Send a Tip',
          'min_custom', 1
        )
      )
    end,
  updated_at = now();

comment on table public.donations is 'One-time Stripe tip jar payments (tips/donations)';

NOTIFY pgrst, 'reload schema';
