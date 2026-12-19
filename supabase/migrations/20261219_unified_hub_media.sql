-- Unified hub: media attachments + shared map/completion fields.
-- Idempotent — safe to re-run.

-- Reactions
alter table public.reactions
  add column if not exists media_attachments jsonb default '[]'::jsonb,
  add column if not exists location_text text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists completed_at timestamptz,
  add column if not exists attestation_hash text;

-- Backfill location_text from location when empty
update public.reactions
set location_text = location
where (location_text is null or location_text = '')
  and location is not null
  and location <> '';

-- Q&A
alter table public.qa_questions
  add column if not exists media_attachments jsonb default '[]'::jsonb,
  add column if not exists location_text text,
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists completed_at timestamptz,
  add column if not exists attestation_hash text,
  add column if not exists show_name boolean default false;

-- Stories
alter table public.anonymous_stories
  add column if not exists media_attachments jsonb default '[]'::jsonb,
  add column if not exists completed_at timestamptz,
  add column if not exists topic text;

comment on column public.reactions.media_attachments is 'JSON array of {type,url,r2_key,mime,name}';
comment on column public.qa_questions.media_attachments is 'JSON array of {type,url,r2_key,mime,name}';
comment on column public.anonymous_stories.media_attachments is 'JSON array of {type,url,r2_key,mime,name}';
