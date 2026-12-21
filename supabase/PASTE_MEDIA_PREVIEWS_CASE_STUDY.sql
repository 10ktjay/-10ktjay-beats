-- =============================================================================
-- Media Previews case-study tags + OG fields (paste into Supabase → SQL Editor)
-- Idempotent. Safe to re-run. Extends public.video_previews.
-- =============================================================================

alter table if exists public.video_previews
  add column if not exists case_format text,
  add column if not exists case_deliverables text,
  add column if not exists case_turnaround text,
  add column if not exists case_result text,
  add column if not exists og_title text,
  add column if not exists og_description text,
  add column if not exists og_image_url text;

comment on column public.video_previews.case_format is 'Case study: Format tag';
comment on column public.video_previews.case_deliverables is 'Case study: Deliverables tag';
comment on column public.video_previews.case_turnaround is 'Case study: Turnaround tag';
comment on column public.video_previews.case_result is 'Case study: Result tag';
comment on column public.video_previews.og_title is 'Optional Open Graph title override';
comment on column public.video_previews.og_description is 'Optional Open Graph description override';
comment on column public.video_previews.og_image_url is 'Optional Open Graph image (falls back to thumbnail_url)';

NOTIFY pgrst, 'reload schema';
