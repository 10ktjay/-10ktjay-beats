-- Admin RBAC, Q&A, anonymous stories, uploads, reaction completion.
-- Run in Supabase Dashboard → SQL Editor (or via supabase db push).

-- ---------------------------------------------------------------------------
-- Profiles: bans, permissions, Stripe ids
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists permissions jsonb default '{}'::jsonb,
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_reason text,
  add column if not exists role text not null default 'user',
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text;

comment on column public.profiles.permissions is 'JSON map of PermissionKey booleans for RBAC';

-- ---------------------------------------------------------------------------
-- Reactions: completion tracking
-- ---------------------------------------------------------------------------

alter table public.reactions
  add column if not exists completed_at timestamptz;

-- ---------------------------------------------------------------------------
-- Q&A
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- Anonymous stories
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- Uploads catalog (admin media library)
-- ---------------------------------------------------------------------------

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
