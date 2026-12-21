-- =============================================================================
-- WEB-64: 45s preview clip window (paste into Supabase → SQL Editor → Run)
-- Adds preview_start_sec + preview_mode on public.beats and public.tracks.
-- App also persists the same fields on uploads.metadata for OCC + catalog.
-- Client players enforce [start, start+45] for unpaid storefront previews.
-- Server-side audio trim is NOT applied here — preview files remain full length;
-- the storefront clamps seeks / pauses at the window end. Optional ffmpeg trim
-- can be layered later without changing these columns.
-- =============================================================================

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
