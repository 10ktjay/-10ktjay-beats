-- WEB-86: homepage hero subtitle — video clips → video editing.
-- Twin of supabase/PASTE_VIDEO_EDITING_HOMEPAGE_COPY.sql

update public.site_settings
set
  settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object(
    'hero_subheadline',
    'Lease beats with clear tiers, or book mix/master and video editing — pricing up front, stems when you need them.'
  ),
  updated_at = now()
where id = 'main'
  and coalesce(settings->>'hero_subheadline', '') in (
    '',
    'Lease beats with clear tiers, or book mix/master and video clips — pricing up front, stems when you need them.'
  );

notify pgrst, 'reload schema';
