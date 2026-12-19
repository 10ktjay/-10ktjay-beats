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
    and (
      status ilike '%complete%'
      or status ilike '%feature%'
      or status ilike '%public%'
      or completed_at is not null
    )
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
