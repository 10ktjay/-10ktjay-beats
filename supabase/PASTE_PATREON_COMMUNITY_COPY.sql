-- Paste into Supabase → SQL Editor → Run (idempotent).
-- WEB-85: live CMS copy for Patreon community tiers.
-- Updates matching FAQ answers and the default newsletter body only.
-- Does NOT delete FAQs, overwrite custom FAQ questions, or touch orders / Stripe / packages.
-- Paste twin: supabase/migrations/20270104_patreon_community_copy.sql

update public.faqs
set
  answer = 'You control what goes public. Reactions only appear on /react when you opt into a public pin. Q&A and Stories follow the same visibility rules — hidden or deleted items never show on the map. Anyone can submit. Tory still dips into free submissions sometimes. Patreon members get first dibs and help pick what hits the stream and the voting ballot. Discord: #music-beats-and-samples, #reaction-and-movie-picks, #qa-and-story-times, #anon-stories, #ballot-picks.',
  updated_at = now()
where lower(trim(question)) = lower(trim('Is the Reactions map anonymous?'));

update public.faqs
set
  answer = 'Vault is the drops area for tagged tapes, freebies, and archive listens — separate from paid beat leases on /beats. Some vault items are free; others unlock with a one-off purchase. Community tiers live on Patreon. Beat leases, mixing/mastering, and video editing bookings stay on 10kundergroundmix.com.',
  updated_at = now()
where lower(trim(question)) = lower(trim('What is the Vault?'));

update public.site_settings
set
  settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object(
    'newsletter_body',
    'Get beat-drop alerts and early booking windows — no spam, just signal.'
  ),
  updated_at = now()
where id = 'main'
  and coalesce(settings->>'newsletter_body', '') = 'Get beat-drop alerts, VIP vault peeks, and early booking windows — no spam, just signal.';

notify pgrst, 'reload schema';
