-- Allow completed status on hub tables + owner/service-role friendly update policies.

-- ---------------------------------------------------------------------------
-- reactions: ensure completion columns
-- ---------------------------------------------------------------------------

alter table public.reactions
  add column if not exists completed_at timestamptz;

alter table public.reactions enable row level security;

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

-- ---------------------------------------------------------------------------
-- qa_questions: allow status = completed
-- ---------------------------------------------------------------------------

alter table public.qa_questions
  add column if not exists completed_at timestamptz;

alter table public.qa_questions drop constraint if exists qa_questions_status_check;
alter table public.qa_questions
  add constraint qa_questions_status_check
  check (status in ('pending', 'answered', 'hidden', 'completed'));

alter table public.qa_questions enable row level security;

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

-- ---------------------------------------------------------------------------
-- anonymous_stories: allow status = completed
-- ---------------------------------------------------------------------------

alter table public.anonymous_stories
  add column if not exists completed_at timestamptz;

alter table public.anonymous_stories drop constraint if exists anonymous_stories_status_check;
alter table public.anonymous_stories
  add constraint anonymous_stories_status_check
  check (status in ('pending', 'approved', 'rejected', 'completed'));

alter table public.anonymous_stories enable row level security;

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

-- Public feed still readable after Mark Completed
drop policy if exists "Anyone can read answered QA" on public.qa_questions;
create policy "Anyone can read answered QA"
  on public.qa_questions for select
  to anon, authenticated
  using (status in ('answered', 'completed'));

drop policy if exists "Anyone can read approved stories" on public.anonymous_stories;
create policy "Anyone can read approved stories"
  on public.anonymous_stories for select
  to anon, authenticated
  using (status in ('approved', 'completed'));

comment on column public.reactions.completed_at is 'Set when Mark Completed is used on Live Submissions Desk';
comment on column public.qa_questions.completed_at is 'Set when Mark Completed / Publish answer finishes the item';
comment on column public.anonymous_stories.completed_at is 'Set when Mark Completed / Approve finishes the item';
