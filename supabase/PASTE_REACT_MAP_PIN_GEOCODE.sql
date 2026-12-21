-- WEB-47 / Reactions map pins: diagnostic + optional inspection SQL.
-- Lat/lng backfill is done by the app (Nominatim) via POST /api/admin/hub/geocode
-- or "Geocode location → pin" / Live Desk auto-backfill — not by SQL alone.
-- No secrets. Safe to run in Supabase SQL editor.

-- Public /react visibility (app + RLS):
--   reactions:        consent_public = true AND coalesce(is_hidden,false) = false  (any status)
--   qa_questions:     status in ('answered','completed') AND not hidden
--   anonymous_stories: status in ('approved','completed') AND not hidden
-- Pending (desk filter) = not completed. Hidden = is_hidden (independent of Pending).

-- Rows with location text but missing coordinates (candidates for geocode backfill):
select 'reaction'::text as kind,
       id,
       coalesce(nullif(trim(location_text), ''), nullif(trim(location), '')) as location_text,
       lat,
       lng,
       status,
       is_hidden,
       consent_public
from public.reactions
where coalesce(nullif(trim(coalesce(location_text, location)), ''), '') <> ''
  and (lat is null or lng is null)

union all

select 'qa',
       id,
       nullif(trim(location_text), ''),
       lat,
       lng,
       status,
       is_hidden,
       null
from public.qa_questions
where coalesce(nullif(trim(location_text), ''), '') <> ''
  and (lat is null or lng is null)

union all

select 'story',
       id,
       nullif(trim(location_text), ''),
       lat,
       lng,
       status,
       is_hidden,
       null
from public.anonymous_stories
where coalesce(nullif(trim(location_text), ''), '') <> ''
  and (lat is null or lng is null)

order by kind, id;
