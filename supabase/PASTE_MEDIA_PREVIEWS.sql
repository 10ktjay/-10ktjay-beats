-- =============================================================================
-- WEB-8: Media Previews schema (paste into Supabase → SQL Editor → Run)
-- Creates public.video_previews + public.ab_demos with RLS, then reloads
-- PostgREST schema cache so "schema cache" errors clear immediately.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- video_previews
-- ---------------------------------------------------------------------------

create table if not exists public.video_previews (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null
    check (category in ('clip', 'visualizer', 'edit')),
  aspect_ratio text not null default '16:9'
    check (aspect_ratio in ('9:16', '16:9')),
  video_url text not null,
  thumbnail_url text,
  r2_key text,
  is_featured boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists video_previews_featured_idx
  on public.video_previews (is_featured, sort_order, created_at desc);

alter table public.video_previews enable row level security;

drop policy if exists "Anyone can read featured video previews" on public.video_previews;
create policy "Anyone can read featured video previews"
  on public.video_previews for select
  to anon, authenticated
  using (is_featured = true);

-- Writes go through the service-role admin API (no direct client insert/update/delete).

-- ---------------------------------------------------------------------------
-- ab_demos (Deck A raw + Deck B mastered)
-- ---------------------------------------------------------------------------

create table if not exists public.ab_demos (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'A/B Monitor',
  raw_url text not null,
  master_url text not null,
  raw_r2_key text,
  master_r2_key text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists ab_demos_active_idx
  on public.ab_demos (is_active, created_at desc);

alter table public.ab_demos enable row level security;

drop policy if exists "Anyone can read active ab demos" on public.ab_demos;
create policy "Anyone can read active ab demos"
  on public.ab_demos for select
  to anon, authenticated
  using (is_active = true);

comment on table public.video_previews is 'Owner-managed video/clip showcase cards for Book Me → Video tab';
comment on table public.ab_demos is 'Owner-managed Raw vs Mastered A/B audio pairs for dual-deck monitor';

-- Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
