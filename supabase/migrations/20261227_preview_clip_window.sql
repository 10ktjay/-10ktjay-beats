-- WEB-64: Owner-selectable 45s preview windows on beats + vault tracks.
-- Mirrors supabase/PASTE_PREVIEW_CLIP_WINDOW.sql

alter table if exists public.beats
  add column if not exists preview_start_sec integer not null default 0;

alter table if exists public.beats
  add column if not exists preview_mode text not null default 'first45';

alter table if exists public.tracks
  add column if not exists preview_start_sec integer not null default 0;

alter table if exists public.tracks
  add column if not exists preview_mode text not null default 'first45';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'beats_preview_mode_check'
  ) then
    alter table public.beats
      add constraint beats_preview_mode_check
      check (preview_mode in ('first45', 'manual', 'auto'));
  end if;
exception
  when undefined_table then
    raise notice 'beats table missing — skipped preview_mode check';
  when others then
    raise notice 'beats_preview_mode_check skipped: %', sqlerrm;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'tracks_preview_mode_check'
  ) then
    alter table public.tracks
      add constraint tracks_preview_mode_check
      check (preview_mode in ('first45', 'manual', 'auto'));
  end if;
exception
  when undefined_table then
    raise notice 'tracks table missing — skipped preview_mode check';
  when others then
    raise notice 'tracks_preview_mode_check skipped: %', sqlerrm;
end $$;

-- Clamp stored starts for any rows that already have duration_sec (tracks).
update public.tracks
set preview_start_sec = greatest(
  0,
  least(
    preview_start_sec,
    greatest(0, coalesce(duration_sec, 0) - 45)
  )
)
where preview_start_sec is not null;

notify pgrst, 'reload schema';
