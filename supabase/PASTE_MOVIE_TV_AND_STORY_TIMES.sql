-- Paste into Supabase → SQL Editor → Run (idempotent).
-- Movie / TV / Anime suggestions + comments, and Story-Time topic prompts.
-- Does NOT apply automatically. Do not run from the app.
-- Twin: supabase/migrations/20270106_movie_tv_and_story_times.sql

create table if not exists public.movie_tv_suggestions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null,
  genre text,
  author_name text not null default 'Anonymous',
  note text,
  link text,
  upvote_count integer not null default 0,
  created_at timestamptz not null default now(),
  constraint movie_tv_suggestions_title_present check (char_length(btrim(title)) >= 1),
  constraint movie_tv_suggestions_kind_check check (kind in ('Movie', 'TV Show', 'Anime', 'Other')),
  constraint movie_tv_suggestions_upvote_nonnegative check (upvote_count >= 0)
);

create index if not exists movie_tv_suggestions_created_idx
  on public.movie_tv_suggestions (created_at desc);

create index if not exists movie_tv_suggestions_upvotes_idx
  on public.movie_tv_suggestions (upvote_count desc, created_at desc);

create table if not exists public.movie_tv_comments (
  id uuid primary key default gen_random_uuid(),
  suggestion_id uuid not null references public.movie_tv_suggestions (id) on delete cascade,
  author_name text not null default 'Anonymous',
  body text not null,
  created_at timestamptz not null default now(),
  constraint movie_tv_comments_body_present check (char_length(btrim(body)) >= 1)
);

create index if not exists movie_tv_comments_suggestion_created_idx
  on public.movie_tv_comments (suggestion_id, created_at asc);

create table if not exists public.story_times (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  author_name text,
  category text not null default 'Other',
  topic text not null,
  context text,
  link text,
  created_at timestamptz not null default now(),
  constraint story_times_topic_present check (char_length(btrim(topic)) >= 1)
);

create index if not exists story_times_created_idx
  on public.story_times (created_at desc);

alter table public.movie_tv_suggestions enable row level security;
alter table public.movie_tv_comments enable row level security;
alter table public.story_times enable row level security;

drop policy if exists "Anyone can read movie tv suggestions" on public.movie_tv_suggestions;
create policy "Anyone can read movie tv suggestions"
  on public.movie_tv_suggestions for select
  to anon, authenticated
  using (true);

drop policy if exists "Anyone can read movie tv comments" on public.movie_tv_comments;
create policy "Anyone can read movie tv comments"
  on public.movie_tv_comments for select
  to anon, authenticated
  using (true);

drop policy if exists "Anyone can read story times" on public.story_times;
create policy "Anyone can read story times"
  on public.story_times for select
  to anon, authenticated
  using (true);

-- Writes go through the service-role API. No public insert/update/delete policies.

comment on table public.movie_tv_suggestions is 'Movies, TV Shows & Anime reaction suggestions';
comment on table public.movie_tv_comments is 'Inline comments on movie_tv_suggestions';
comment on table public.story_times is 'Story-Time topic / prompt submissions';
