-- Hide from public site flag for Live Submissions Desk moderation.

alter table public.reactions
  add column if not exists is_hidden boolean not null default false;

alter table public.qa_questions
  add column if not exists is_hidden boolean not null default false;

alter table public.anonymous_stories
  add column if not exists is_hidden boolean not null default false;

create index if not exists reactions_is_hidden_idx on public.reactions (is_hidden);
create index if not exists qa_questions_is_hidden_idx on public.qa_questions (is_hidden);
create index if not exists anonymous_stories_is_hidden_idx on public.anonymous_stories (is_hidden);

-- Public read policies: never expose hidden rows
drop policy if exists "Anyone can read public reactions" on public.reactions;
create policy "Anyone can read public reactions"
  on public.reactions for select
  to anon, authenticated
  using (
    consent_public = true
    and is_hidden = false
    and (
      status ilike '%complete%'
      or status ilike '%feature%'
      or status ilike '%public%'
      or completed_at is not null
    )
  );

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

comment on column public.reactions.is_hidden is 'When true, excluded from public Reactions / Feed / Map';
comment on column public.qa_questions.is_hidden is 'When true, excluded from public Q&A / Feed / Map';
comment on column public.anonymous_stories.is_hidden is 'When true, excluded from public Stories / Feed / Map';
