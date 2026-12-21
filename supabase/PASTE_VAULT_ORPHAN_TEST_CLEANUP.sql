-- Paste into Supabase → SQL Editor → Run.
-- WEB-74: Soft-delete orphaned "test" Beat tapes still on /vault after Upload Center
-- hide/delete removed the matching uploads rows (uploads ≠ releases).
--
-- Prefer soft-delete (aligns with PASTE_MEDIA_VISIBILITY / visibility schema).
-- Safe to re-run. Preview with the SELECT first, then run the UPDATE.

-- ---------------------------------------------------------------------------
-- 1) Preview rows that will be soft-deleted
-- ---------------------------------------------------------------------------

select
  id,
  title,
  type,
  is_published,
  coalesce(is_hidden, false) as is_hidden,
  hidden_at,
  deleted_at,
  release_date,
  created_at
from public.releases
where lower(btrim(title)) = 'test'
  and type = 'beat_tape'
  and (
    created_at::date in (date '2026-12-20', date '2026-12-21')
    or release_date in (date '2026-12-20', date '2026-12-21')
  )
  and deleted_at is null
order by created_at desc;

-- ---------------------------------------------------------------------------
-- 2) Soft-delete those orphan Beat tapes (hide + deleted_at + unpublish)
-- ---------------------------------------------------------------------------

update public.releases
set
  is_hidden = true,
  hidden_at = coalesce(hidden_at, now()),
  deleted_at = coalesce(deleted_at, now()),
  is_published = false
where lower(btrim(title)) = 'test'
  and type = 'beat_tape'
  and (
    created_at::date in (date '2026-12-20', date '2026-12-21')
    or release_date in (date '2026-12-20', date '2026-12-21')
  )
  and deleted_at is null;

-- Soft-delete child tracks (visibility inherits parent; deleted_at is belt-and-suspenders)
update public.tracks t
set deleted_at = coalesce(t.deleted_at, now())
from public.releases r
where t.release_id = r.id
  and lower(btrim(r.title)) = 'test'
  and r.type = 'beat_tape'
  and (
    r.created_at::date in (date '2026-12-20', date '2026-12-21')
    or r.release_date in (date '2026-12-20', date '2026-12-21')
  );

-- ---------------------------------------------------------------------------
-- Fallback if visibility columns are missing (run only if UPDATE above errors
-- on is_hidden / deleted_at — also paste PASTE_MEDIA_VISIBILITY.sql first):
--
-- update public.releases
-- set is_published = false
-- where lower(btrim(title)) = 'test'
--   and type = 'beat_tape'
--   and (
--     created_at::date in (date '2026-12-20', date '2026-12-21')
--     or release_date in (date '2026-12-20', date '2026-12-21')
--   );
-- ---------------------------------------------------------------------------

notify pgrst, 'reload schema';
