-- Paste into Supabase → SQL Editor → Run (idempotent).
-- WEB-81: Intermediate Studio Tier pricing.
-- Updates site_settings license sheet defaults + upserts Intermediate service_packages.
-- Does NOT touch: beats.price_* rows, custom_beat_prices, orders, Stripe sessions,
-- other custom service_packages, sale_price_override / is_active / is_popular on upserted rows.
-- Paste twin: supabase/migrations/20270101_intermediate_studio_pricing.sql

-- ---------------------------------------------------------------------------
-- 1) License sheet defaults (fallback when a beat has no per-tier override)
-- ---------------------------------------------------------------------------
create table if not exists public.site_settings (
  id text primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id, settings, updated_at)
values ('main', '{}'::jsonb, now())
on conflict (id) do nothing;

update public.site_settings
set
  settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object(
    'license_basic', 39.99,
    'license_premium', 129.99,
    'license_exclusive', 750
  ),
  updated_at = now()
where id = 'main';

-- ---------------------------------------------------------------------------
-- 2) Intermediate Studio packages (upsert by id; leave custom packages alone)
-- ---------------------------------------------------------------------------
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
  updated_at timestamptz not null default now(),
  sale_price_override numeric(10,2)
);

alter table if exists public.service_packages add column if not exists summary text not null default '';
alter table if exists public.service_packages add column if not exists includes jsonb not null default '[]'::jsonb;
alter table if exists public.service_packages add column if not exists price numeric(10,2) not null default 0;
alter table if exists public.service_packages add column if not exists days integer not null default 1;
alter table if exists public.service_packages add column if not exists days_max integer;
alter table if exists public.service_packages add column if not exists rush numeric(10,2) not null default 0;
alter table if exists public.service_packages add column if not exists is_popular boolean not null default false;
alter table if exists public.service_packages add column if not exists is_active boolean not null default true;
alter table if exists public.service_packages add column if not exists sort_order integer not null default 0;
alter table if exists public.service_packages add column if not exists updated_at timestamptz not null default now();
alter table if exists public.service_packages add column if not exists sale_price_override numeric(10,2);

insert into public.service_packages (
  id, category, name, summary, includes, price, days, days_max, rush, sort_order, updated_at
)
values
  (
    'stereo',
    'mix',
    'Mastering',
    'Loudness, tone, and a clean master on a finished stereo mix.',
    '["Stereo WAV in (24-bit preferred)","Mastered WAV out","2–3 revisions"]'::jsonb,
    65,
    2,
    null,
    50,
    0,
    now()
  ),
  (
    'vocal',
    'mix',
    'Vocal Mix',
    'Lead vocal production over your beat, then a finished master.',
    '["Vocal balance and effects","Mastered stereo WAV","2–3 revisions"]'::jsonb,
    125,
    4,
    null,
    50,
    1,
    now()
  ),
  (
    'stem',
    'mix',
    'Full Mix+Master',
    'A full mix from stems (Pro Tools–friendly WAVs), printed and mastered for release.',
    '["Stem session mix","Mastered WAV print","2–3 revisions"]'::jsonb,
    225,
    7,
    null,
    50,
    2,
    now()
  ),
  (
    'queue-skip',
    'mix',
    'Queue Skip',
    'Jump the Listen & React / studio intake queue for faster pickup.',
    '["Priority intake","Same-day queue bump when available","Reference link or notes"]'::jsonb,
    30,
    1,
    null,
    50,
    3,
    now()
  ),
  (
    'full-review',
    'mix',
    'Full Review',
    'Detailed written notes on mix, arrangement, and release readiness.',
    '["Written feedback pass","Timestamped notes","2–3 revision rounds of notes"]'::jsonb,
    150,
    3,
    null,
    50,
    4,
    now()
  ),
  (
    'clip-single',
    'video',
    'Short-Form Clip',
    'One vertical short-form cut with captions and a platform-ready export.',
    '["Captions / text overlays","Platform-ready export","2–3 revisions"]'::jsonb,
    80,
    3,
    null,
    50,
    10,
    now()
  )
on conflict (id) do update set
  category = excluded.category,
  name = excluded.name,
  summary = excluded.summary,
  includes = excluded.includes,
  price = excluded.price,
  days = excluded.days,
  days_max = excluded.days_max,
  rush = excluded.rush,
  sort_order = excluded.sort_order,
  updated_at = now();
  -- Preserves: is_active, is_popular, sale_price_override, and any non-listed package rows.

-- ---------------------------------------------------------------------------
-- 3) FAQ copy refresh (match by question; leave custom FAQs alone)
-- ---------------------------------------------------------------------------
update public.faqs
set
  answer = 'Typical turnarounds (editable per package in OCC): Mastering ~2 days, Vocal Mix ~4 days, Full Mix+Master ~7 days, Full Review ~3 days, Full Album Mix & Master ~21 days. Rush is +$50 on Intermediate packages (listed on /book). Short-Form Clip and other video usually land in about 3–7 days depending on the tier.',
  updated_at = now()
where lower(trim(question)) = lower(trim('How long does mixing / mastering take?'));

update public.faqs
set
  answer = 'Intermediate Studio packages include 2–3 revision rounds (listed on each /book card). Need another pass after that? Add Extra revision (+$25) at booking, or ask before work continues. Send consolidated notes in one pass when you can — it keeps turnaround tight.',
  updated_at = now()
where lower(trim(question)) = lower(trim('How many revisions are included?'));

notify pgrst, 'reload schema';
