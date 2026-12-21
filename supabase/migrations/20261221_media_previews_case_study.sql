-- Case-study tags + OG fields on video_previews.

alter table if exists public.video_previews
  add column if not exists case_format text,
  add column if not exists case_deliverables text,
  add column if not exists case_turnaround text,
  add column if not exists case_result text,
  add column if not exists og_title text,
  add column if not exists og_description text,
  add column if not exists og_image_url text;
