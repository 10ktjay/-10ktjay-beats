-- Paste into Supabase → SQL Editor → Run (idempotent).
-- Updates leftover default newsletter CMS title/body only.
-- Does not overwrite custom OCC newsletter copy.
-- Paste twin: supabase/migrations/20270108_newsletter_stay_updated_copy.sql

update public.site_settings
set
  settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object(
    'newsletter_title',
    case
      when coalesce(settings->>'newsletter_title', '') = 'Don''t miss a drop'
        then 'Stay updated, never miss out on anything.'
      else settings->>'newsletter_title'
    end,
    'newsletter_body',
    case
      when coalesce(settings->>'newsletter_body', '') in (
        'Get beat-drop alerts and early booking windows — no spam, just signal.',
        'Get beat-drop alerts and early booking windows—no spam, just signal.',
        'Get beat-drop alerts, VIP vault peeks, and early booking windows — no spam, just signal.',
        'Get beat-drop alerts, VIP vault peeks, and early booking windows—no spam, just signal.'
      )
        then 'Get notified about everything happening in 10K Underground — watch parties, reaction nights, podcast drops, Q&As, story times, gaming, new beats, bookings, and site updates. No spam.'
      else settings->>'newsletter_body'
    end
  ),
  updated_at = now()
where id = 'main'
  and (
    coalesce(settings->>'newsletter_title', '') = 'Don''t miss a drop'
    or coalesce(settings->>'newsletter_body', '') in (
      'Get beat-drop alerts and early booking windows — no spam, just signal.',
      'Get beat-drop alerts and early booking windows—no spam, just signal.',
      'Get beat-drop alerts, VIP vault peeks, and early booking windows — no spam, just signal.',
      'Get beat-drop alerts, VIP vault peeks, and early booking windows—no spam, just signal.'
    )
  );

notify pgrst, 'reload schema';
