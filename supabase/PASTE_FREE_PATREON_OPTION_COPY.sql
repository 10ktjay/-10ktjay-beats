-- Paste into Supabase → SQL Editor → Run (idempotent).
-- Free Patreon option copy for live CMS FAQ answers.
-- Updates matching FAQ answers only.
-- Does NOT delete FAQs, overwrite custom FAQ questions, or touch orders / Stripe / packages.
-- Paste twin: supabase/migrations/20270105_free_patreon_option_copy.sql

update public.faqs
set
  answer = 'You control what goes public. Reactions only appear on /react when you opt into a public pin. Q&A and Stories follow the same visibility rules — hidden or deleted items never show on the map. Anyone can submit. Tory still dips into free submissions sometimes. Patreon members get first dibs and help pick what hits the stream and the voting ballot. You don''t need a paid membership to join or participate — Patreon has a free option too. Everyone gets access to submit and hang out; paid members just get first dibs and priority voting. Discord: #music-beats-and-samples, #reaction-and-movie-picks, #qa-and-story-times, #anon-stories, #ballot-picks.',
  updated_at = now()
where lower(trim(question)) = lower(trim('Is the Reactions map anonymous?'));

update public.faqs
set
  answer = 'Vault is the drops area for tagged tapes, freebies, and archive listens — separate from paid beat leases on /beats. Some vault items are free; others unlock with a one-off purchase. Community tiers live on Patreon, including a free option. Beat leases, mixing/mastering, and video editing bookings stay on 10kundergroundmix.com.',
  updated_at = now()
where lower(trim(question)) = lower(trim('What is the Vault?'));

notify pgrst, 'reload schema';
