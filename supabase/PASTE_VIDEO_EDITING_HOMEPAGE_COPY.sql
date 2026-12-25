-- Paste into Supabase → SQL Editor → Run (idempotent).
-- WEB-86: homepage hero subtitle — video clips → video editing.
-- Updates site_settings.settings.hero_subheadline only when it still matches the previous default.
-- Does NOT overwrite a custom OCC subtitle, FAQs, packages, orders, or Stripe.
-- Paste twin: supabase/migrations/20270105_video_editing_homepage_copy.sql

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
