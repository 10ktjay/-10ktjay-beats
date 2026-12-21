-- WEB-75: Public /react map visibility — no approved/answered gate.
-- Public SELECT: not hidden + not soft-deleted (any status).
-- Hide/Delete updates: owner, admin role, or moderation_users permission.
-- Paste twin: supabase/PASTE_REACT_MAP_VISIBILITY.sql

-- ---------------------------------------------------------------------------
-- Columns: hidden_at + deleted_at (is_hidden already exists)
-- ---------------------------------------------------------------------------

alter table if exists public.reactions
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.reactions
  add column if not exists hidden_at timestamptz;

alter table if exists public.reactions
  add column if not exists deleted_at timestamptz;

alter table if exists public.qa_questions
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.qa_questions
  add column if not exists hidden_at timestamptz;

alter table if exists public.qa_questions
  add column if not exists deleted_at timestamptz;

alter table if exists public.anonymous_stories
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.anonymous_stories
  add column if not exists hidden_at timestamptz;

alter table if exists public.anonymous_stories
  add column if not exists deleted_at timestamptz;

create index if not exists reactions_visibility_idx
  on public.reactions (is_hidden, deleted_at, created_at desc);

create index if not exists qa_questions_visibility_idx
  on public.qa_questions (is_hidden, deleted_at, created_at desc);

create index if not exists anonymous_stories_visibility_idx
  on public.anonymous_stories (is_hidden, deleted_at, created_at desc);

-- ---------------------------------------------------------------------------
-- Public SELECT: visibility only (status is admin-queue, not map hiding)
-- Reactions still require consent_public (user opted into the public map).
-- ---------------------------------------------------------------------------

alter table if exists public.reactions enable row level security;
alter table if exists public.qa_questions enable row level security;
alter table if exists public.anonymous_stories enable row level security;

drop policy if exists "Anyone can read public reactions" on public.reactions;
create policy "Anyone can read public reactions"
  on public.reactions for select
  to anon, authenticated
  using (
    consent_public = true
    and coalesce(is_hidden, false) = false
    and hidden_at is null
    and deleted_at is null
  );

drop policy if exists "Anyone can read answered QA" on public.qa_questions;
create policy "Anyone can read answered QA"
  on public.qa_questions for select
  to anon, authenticated
  using (
    coalesce(is_hidden, false) = false
    and hidden_at is null
    and deleted_at is null
  );

drop policy if exists "Anyone can read approved stories" on public.anonymous_stories;
create policy "Anyone can read approved stories"
  on public.anonymous_stories for select
  to anon, authenticated
  using (
    coalesce(is_hidden, false) = false
    and hidden_at is null
    and deleted_at is null
  );

-- ---------------------------------------------------------------------------
-- Update: owner / admin / moderation_users (API uses service role; RLS for clients)
-- ---------------------------------------------------------------------------

drop policy if exists "Owners update reactions" on public.reactions;
drop policy if exists "Moderators update reactions" on public.reactions;
create policy "Moderators update reactions"
  on public.reactions for update
  to authenticated
  using (
    public.is_owner()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'admin'
    )
    or public.has_perm('moderation_users')
  )
  with check (
    public.is_owner()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'admin'
    )
    or public.has_perm('moderation_users')
  );

drop policy if exists "Owners update QA" on public.qa_questions;
drop policy if exists "Moderators update QA" on public.qa_questions;
create policy "Moderators update QA"
  on public.qa_questions for update
  to authenticated
  using (
    public.is_owner()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'admin'
    )
    or public.has_perm('moderation_users')
  )
  with check (
    public.is_owner()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'admin'
    )
    or public.has_perm('moderation_users')
  );

drop policy if exists "Owners update stories" on public.anonymous_stories;
drop policy if exists "Moderators update stories" on public.anonymous_stories;
create policy "Moderators update stories"
  on public.anonymous_stories for update
  to authenticated
  using (
    public.is_owner()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'admin'
    )
    or public.has_perm('moderation_users')
  )
  with check (
    public.is_owner()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'admin'
    )
    or public.has_perm('moderation_users')
  );

-- Soft-delete is an UPDATE (deleted_at); block hard DELETE for non-service clients.
drop policy if exists "Moderators delete reactions" on public.reactions;
drop policy if exists "Moderators delete QA" on public.qa_questions;
drop policy if exists "Moderators delete stories" on public.anonymous_stories;

comment on column public.reactions.hidden_at is 'When set, treated as hidden (same as is_hidden=true); excluded from /react';
comment on column public.reactions.deleted_at is 'Soft-delete — excluded from /react; R2 purged by app';
comment on column public.qa_questions.hidden_at is 'When set, treated as hidden; excluded from /react';
comment on column public.qa_questions.deleted_at is 'Soft-delete — excluded from /react';
comment on column public.anonymous_stories.hidden_at is 'When set, treated as hidden; excluded from /react';
comment on column public.anonymous_stories.deleted_at is 'Soft-delete — excluded from /react';

comment on policy "Anyone can read public reactions" on public.reactions is
  'Public map/feed: consenting + not hidden + not deleted, any status.';
comment on policy "Anyone can read answered QA" on public.qa_questions is
  'Public map/feed: not hidden + not deleted, any status (pending|answered|completed).';
comment on policy "Anyone can read approved stories" on public.anonymous_stories is
  'Public map/feed: not hidden + not deleted, any status (pending|approved|completed).';

notify pgrst, 'reload schema';
