-- Creator rights attestation columns + vault releases/tracks schema.
-- Run in Supabase Dashboard → SQL Editor (or via supabase db push).

-- ---------------------------------------------------------------------------
-- Attestation fields on existing submission tables
-- ---------------------------------------------------------------------------

alter table public.reactions
  add column if not exists attestation_hash text,
  add column if not exists attested_at timestamptz,
  add column if not exists consent_granted boolean default false;

alter table public.bookings
  add column if not exists attestation_hash text,
  add column if not exists attested_at timestamptz,
  add column if not exists consent_granted boolean default false;

comment on column public.reactions.attestation_hash is 'SHA-256 of submitter + asset + consent + ISO timestamp';
comment on column public.bookings.attestation_hash is 'SHA-256 of submitter + asset + consent + ISO timestamp';

-- ---------------------------------------------------------------------------
-- Vault releases (beat tapes, DJ mixes, albums, mixtapes)
-- ---------------------------------------------------------------------------

create table if not exists public.releases (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid references auth.users (id) on delete set null,
  title text not null,
  type text not null check (type in ('mixtape', 'album', 'beat_tape', 'dj_mix')),
  cover_url text,
  release_date date,
  min_tier text not null default 'free' check (min_tier in ('free', 'insider', 'vip')),
  is_published boolean not null default false,
  attestation_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null references public.releases (id) on delete cascade,
  track_number integer not null check (track_number > 0),
  title text not null,
  duration_sec integer,
  r2_audio_key text,
  waveform_json jsonb,
  allow_offline_download boolean not null default false,
  created_at timestamptz not null default now(),
  unique (release_id, track_number)
);

create index if not exists releases_published_idx
  on public.releases (is_published, min_tier, release_date desc);

create index if not exists tracks_release_id_idx
  on public.tracks (release_id, track_number);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.releases enable row level security;
alter table public.tracks enable row level security;

-- Helper: compare membership tiers (free < insider < vip)
create or replace function public.tier_rank(tier text)
returns integer
language sql
immutable
as $$
  select case lower(coalesce(tier, 'free'))
    when 'vip' then 3
    when 'insider' then 2
    else 1
  end;
$$;

create or replace function public.current_membership_tier()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select membership_tier from public.profiles where id = auth.uid()),
    'free'
  );
$$;

-- Published releases readable when the viewer's tier meets min_tier.
-- Anonymous users are treated as free.
drop policy if exists "Published releases by tier" on public.releases;
create policy "Published releases by tier"
  on public.releases
  for select
  to anon, authenticated
  using (
    is_published = true
    and public.tier_rank(public.current_membership_tier()) >= public.tier_rank(min_tier)
  );

-- Creators can manage their own releases (including drafts).
drop policy if exists "Creators manage own releases" on public.releases;
create policy "Creators manage own releases"
  on public.releases
  for all
  to authenticated
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());

-- Tracks inherit visibility from their parent release.
drop policy if exists "Tracks via readable releases" on public.tracks;
create policy "Tracks via readable releases"
  on public.tracks
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.releases r
      where r.id = release_id
        and r.is_published = true
        and public.tier_rank(public.current_membership_tier()) >= public.tier_rank(r.min_tier)
    )
  );

drop policy if exists "Creators manage own tracks" on public.tracks;
create policy "Creators manage own tracks"
  on public.tracks
  for all
  to authenticated
  using (
    exists (
      select 1 from public.releases r
      where r.id = release_id and r.creator_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.releases r
      where r.id = release_id and r.creator_id = auth.uid()
    )
  );
