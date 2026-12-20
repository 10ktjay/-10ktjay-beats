-- =============================================================================
-- 10K UNDERGROUNDMIX — merged migrations (idempotent, safe to re-run)
-- Paste into Supabase Dashboard → SQL Editor → Run
-- Merges:
--   20261218_activity_orders_insert_policies.sql
--   20261218_attestation_and_vault_releases.sql
--   20261219_admin_qa_stories_uploads.sql
--   20261219_unified_hub_media.sql
--   20261219_bookings_quoted_price.sql
--   20261219_bookings_editing_notes.sql
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Activity / orders insert policies
-- ---------------------------------------------------------------------------

drop policy if exists "Users insert own history" on public.activity_history;
create policy "Users insert own history" on public.activity_history
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users insert own orders" on public.orders;
create policy "Users insert own orders" on public.orders
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 2) Attestation fields + vault releases/tracks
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

alter table public.releases enable row level security;
alter table public.tracks enable row level security;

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

drop policy if exists "Published releases by tier" on public.releases;
create policy "Published releases by tier"
  on public.releases
  for select
  to anon, authenticated
  using (
    is_published = true
    and public.tier_rank(public.current_membership_tier()) >= public.tier_rank(min_tier)
  );

drop policy if exists "Creators manage own releases" on public.releases;
create policy "Creators manage own releases"
  on public.releases
  for all
  to authenticated
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());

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

-- ---------------------------------------------------------------------------
-- 3) Admin RBAC, Q&A, anonymous stories, uploads, reaction completion
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists permissions jsonb default '{}'::jsonb,
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_reason text,
  add column if not exists role text not null default 'user',
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text;

comment on column public.profiles.permissions is 'JSON map of PermissionKey booleans for RBAC';

alter table public.reactions
  add column if not exists completed_at timestamptz;

create table if not exists public.qa_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  author_name text,
  topic text not null default 'General',
  question text not null,
  answer text,
  status text not null default 'pending'
    check (status in ('pending', 'answered', 'hidden')),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);

create index if not exists qa_questions_status_idx on public.qa_questions (status, created_at desc);

alter table public.qa_questions enable row level security;

drop policy if exists "Anyone can read answered QA" on public.qa_questions;
create policy "Anyone can read answered QA"
  on public.qa_questions for select
  to anon, authenticated
  using (status = 'answered');

drop policy if exists "Anyone can insert QA" on public.qa_questions;
create policy "Anyone can insert QA"
  on public.qa_questions for insert
  to anon, authenticated
  with check (true);

create table if not exists public.anonymous_stories (
  id uuid primary key default gen_random_uuid(),
  story_text text not null,
  location_text text not null,
  lat double precision,
  lng double precision,
  author_name text,
  show_name boolean not null default false,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  attestation_hash text,
  created_at timestamptz not null default now()
);

create index if not exists anonymous_stories_status_idx
  on public.anonymous_stories (status, created_at desc);

alter table public.anonymous_stories enable row level security;

drop policy if exists "Anyone can read approved stories" on public.anonymous_stories;
create policy "Anyone can read approved stories"
  on public.anonymous_stories for select
  to anon, authenticated
  using (status = 'approved');

drop policy if exists "Anyone can insert stories" on public.anonymous_stories;
create policy "Anyone can insert stories"
  on public.anonymous_stories for insert
  to anon, authenticated
  with check (true);

create table if not exists public.uploads (
  id uuid primary key default gen_random_uuid(),
  uploader_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('beat', 'pack', 'vault', 'photo')),
  title text not null,
  metadata jsonb not null default '{}'::jsonb,
  r2_key text,
  cover_url text,
  preview_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now()
);

create index if not exists uploads_kind_status_idx on public.uploads (kind, status, created_at desc);

alter table public.uploads enable row level security;

drop policy if exists "Authenticated read own uploads" on public.uploads;
create policy "Authenticated read own uploads"
  on public.uploads for select
  to authenticated
  using (uploader_id = auth.uid() or status = 'published');

drop policy if exists "Authenticated insert uploads" on public.uploads;
create policy "Authenticated insert uploads"
  on public.uploads for insert
  to authenticated
  with check (uploader_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4) Unified hub media + map fields
-- ---------------------------------------------------------------------------

alter table public.reactions
  add column if not exists media_attachments jsonb default '[]'::jsonb,
  add column if not exists location_text text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists completed_at timestamptz,
  add column if not exists is_hidden boolean not null default false,
  add column if not exists attestation_hash text;

update public.reactions
set location_text = location
where (location_text is null or location_text = '')
  and location is not null
  and location <> '';

alter table public.qa_questions
  add column if not exists media_attachments jsonb default '[]'::jsonb,
  add column if not exists location_text text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists completed_at timestamptz,
  add column if not exists is_hidden boolean not null default false,
  add column if not exists attestation_hash text,
  add column if not exists show_name boolean default false;

alter table public.anonymous_stories
  add column if not exists media_attachments jsonb default '[]'::jsonb,
  add column if not exists completed_at timestamptz,
  add column if not exists is_hidden boolean not null default false,
  add column if not exists topic text;

comment on column public.reactions.media_attachments is 'JSON array of {type,url,r2_key,mime,name}';
comment on column public.qa_questions.media_attachments is 'JSON array of {type,url,r2_key,mime,name}';
comment on column public.anonymous_stories.media_attachments is 'JSON array of {type,url,r2_key,mime,name}';

-- ---------------------------------------------------------------------------
-- 5) Bookings: quoted price + editing notes + reference_url
-- ---------------------------------------------------------------------------

alter table public.bookings
  add column if not exists package_id text,
  add column if not exists quoted_price_cents integer,
  add column if not exists due_today_cents integer,
  add column if not exists editing_notes text,
  add column if not exists reference_url text;

comment on column public.bookings.quoted_price_cents is 'Package price + rush in USD cents';
comment on column public.bookings.due_today_cents is 'Amount due at booking (50% deposit or full) in USD cents';
comment on column public.bookings.editing_notes is 'Video / clips / bundle editing brief from the client';
comment on column public.bookings.reference_url is 'Optional reference song or video link for sound/look';
comment on column public.bookings.mix_notes is 'Mixing & mastering notes from the client';

-- ---------------------------------------------------------------------------
-- 6) Video previews + A/B demos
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

-- ---------------------------------------------------------------------------
-- 7) Owner Command Center CMS (packages, settings, sections, faqs, promos)
-- ---------------------------------------------------------------------------

create table if not exists public.service_packages (
  id text primary key,
  category text not null check (category in ('mix', 'video', 'bundle')),
  name text not null,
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

create index if not exists service_packages_active_sort_idx
  on public.service_packages (is_active, sort_order, category);

alter table public.service_packages enable row level security;

drop policy if exists "Anyone can read active service packages" on public.service_packages;
create policy "Anyone can read active service packages"
  on public.service_packages for select
  to anon, authenticated
  using (is_active = true);

create table if not exists public.site_settings (
  id text primary key default 'main',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings"
  on public.site_settings for select
  to anon, authenticated
  using (true);

insert into public.site_settings (id, settings)
values ('main', '{}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.site_sections (
  id text primary key,
  label text not null,
  is_visible boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists site_sections_sort_idx
  on public.site_sections (sort_order);

alter table public.site_sections enable row level security;

drop policy if exists "Anyone can read site sections" on public.site_sections;
create policy "Anyone can read site sections"
  on public.site_sections for select
  to anon, authenticated
  using (true);

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists faqs_active_sort_idx
  on public.faqs (is_active, sort_order);

alter table public.faqs enable row level security;

drop policy if exists "Anyone can read active faqs" on public.faqs;
create policy "Anyone can read active faqs"
  on public.faqs for select
  to anon, authenticated
  using (is_active = true);

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null default '',
  percent_off numeric(5,2),
  amount_off numeric(10,2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists promo_codes_active_idx
  on public.promo_codes (is_active, code);

alter table public.promo_codes enable row level security;

drop policy if exists "Anyone can read active promo codes" on public.promo_codes;
create policy "Anyone can read active promo codes"
  on public.promo_codes for select
  to anon, authenticated
  using (is_active = true);
-- Fix RLS for reactions hub tables. Public inserts go through service-role APIs;
-- keep safe public SELECT policies for answered/approved/featured items.

-- ---------------------------------------------------------------------------
-- reactions
-- ---------------------------------------------------------------------------

alter table public.reactions enable row level security;

drop policy if exists "Anyone can read public reactions" on public.reactions;
create policy "Anyone can read public reactions"
  on public.reactions for select
  to anon, authenticated
  using (
    consent_public = true
    and coalesce(is_hidden, false) = false
  );

-- Authenticated users can read their own submissions (any status)
drop policy if exists "Users read own reactions" on public.reactions;
create policy "Users read own reactions"
  on public.reactions for select
  to authenticated
  using (user_id = auth.uid());

-- Direct client inserts are denied; use service-role API routes instead.
drop policy if exists "Anyone can insert reactions" on public.reactions;
drop policy if exists "Authenticated insert reactions" on public.reactions;

-- ---------------------------------------------------------------------------
-- qa_questions — keep public insert for backwards compat, prefer service role
-- ---------------------------------------------------------------------------

alter table public.qa_questions enable row level security;

drop policy if exists "Anyone can read answered QA" on public.qa_questions;
create policy "Anyone can read answered QA"
  on public.qa_questions for select
  to anon, authenticated
  using (status = 'answered');

drop policy if exists "Users read own QA" on public.qa_questions;
create policy "Users read own QA"
  on public.qa_questions for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Anyone can insert QA" on public.qa_questions;
create policy "Anyone can insert QA"
  on public.qa_questions for insert
  to anon, authenticated
  with check (true);

-- ---------------------------------------------------------------------------
-- anonymous_stories
-- ---------------------------------------------------------------------------

alter table public.anonymous_stories enable row level security;

drop policy if exists "Anyone can read approved stories" on public.anonymous_stories;
create policy "Anyone can read approved stories"
  on public.anonymous_stories for select
  to anon, authenticated
  using (status = 'approved');

drop policy if exists "Anyone can insert stories" on public.anonymous_stories;
create policy "Anyone can insert stories"
  on public.anonymous_stories for insert
  to anon, authenticated
  with check (true);

comment on table public.reactions is 'Listen & React submissions — writes via service-role API';
comment on table public.qa_questions is 'Community Q&A — public read answered; writes preferred via service-role API';
comment on table public.anonymous_stories is 'Anonymous stories — public read approved; writes preferred via service-role API';

-- ---------------------------------------------------------------------------
-- Mark Completed: status=completed + owner UPDATE policies
-- (also in migrations/20261219_submissions_update_rls.sql)
-- ---------------------------------------------------------------------------

alter table public.reactions
  add column if not exists completed_at timestamptz;

alter table public.qa_questions
  add column if not exists completed_at timestamptz;

alter table public.anonymous_stories
  add column if not exists completed_at timestamptz;

alter table public.qa_questions drop constraint if exists qa_questions_status_check;
alter table public.qa_questions
  add constraint qa_questions_status_check
  check (status in ('pending', 'answered', 'hidden', 'completed'));

alter table public.anonymous_stories drop constraint if exists anonymous_stories_status_check;
alter table public.anonymous_stories
  add constraint anonymous_stories_status_check
  check (status in ('pending', 'approved', 'rejected', 'completed'));

drop policy if exists "Owners update reactions" on public.reactions;
create policy "Owners update reactions"
  on public.reactions for update
  to authenticated
  using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'toryg54@gmail.com'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'owner'
    )
  )
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'toryg54@gmail.com'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'owner'
    )
  );

drop policy if exists "Owners update QA" on public.qa_questions;
create policy "Owners update QA"
  on public.qa_questions for update
  to authenticated
  using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'toryg54@gmail.com'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'owner'
    )
  )
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'toryg54@gmail.com'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'owner'
    )
  );

drop policy if exists "Owners update stories" on public.anonymous_stories;
create policy "Owners update stories"
  on public.anonymous_stories for update
  to authenticated
  using (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'toryg54@gmail.com'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'owner'
    )
  )
  with check (
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'toryg54@gmail.com'
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'owner'
    )
  );

-- ---------------------------------------------------------------------------
-- Hide from public site (Live Desk Hide / Show)
-- (also in migrations/20261219_submissions_hide_flag.sql)
-- ---------------------------------------------------------------------------

alter table public.reactions
  add column if not exists is_hidden boolean not null default false;

alter table public.qa_questions
  add column if not exists is_hidden boolean not null default false;

alter table public.anonymous_stories
  add column if not exists is_hidden boolean not null default false;

create index if not exists reactions_is_hidden_idx on public.reactions (is_hidden);
create index if not exists qa_questions_is_hidden_idx on public.qa_questions (is_hidden);
create index if not exists anonymous_stories_is_hidden_idx on public.anonymous_stories (is_hidden);

drop policy if exists "Anyone can read answered QA" on public.qa_questions;
create policy "Anyone can read answered QA"
  on public.qa_questions for select
  to anon, authenticated
  using (status in ('answered', 'completed') and is_hidden = false);

drop policy if exists "Anyone can read approved stories" on public.anonymous_stories;
create policy "Anyone can read approved stories"
  on public.anonymous_stories for select
  to anon, authenticated
  using (status in ('approved', 'completed') and is_hidden = false);

-- Public reactions: any status (queued + completed) as long as not hidden
drop policy if exists "Anyone can read public reactions" on public.reactions;
create policy "Anyone can read public reactions"
  on public.reactions for select
  to anon, authenticated
  using (
    consent_public = true
    and coalesce(is_hidden, false) = false
  );

-- ---------------------------------------------------------------------------
-- Account profile UX fields (WEB-6) — 20261220_profile_account_fields
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists artist_name text,
  add column if not exists bio text,
  add column if not exists location text,
  add column if not exists avatar_url text,
  add column if not exists social_instagram text,
  add column if not exists social_x text,
  add column if not exists creator_role text,
  add column if not exists pro_society text,
  add column if not exists ipi_cae text;

-- Refresh PostgREST schema cache after paste
NOTIFY pgrst, 'reload schema';
