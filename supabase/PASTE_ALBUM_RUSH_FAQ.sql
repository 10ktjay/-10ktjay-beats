-- Paste into Supabase → SQL Editor → Run (idempotent).
-- Full Album rush copy only. Does not change package prices or Queue Skip.
-- Paste twin: supabase/migrations/20270113_album_rush_faq.sql

update public.faqs
set answer = 'Typical turnarounds (editable per package in OCC): Mastering ~2 days, Vocal Mix ~4 days, Full Mix+Master ~7 days, Full Review ~3 days, Full Album Mix & Master ~21 days. Rush is +$50 on Intermediate packages (listed on /book). Full Album rush is +$350.00. Video clips: Single $14, 6-Clip Pack $60, 20-Clip Pack $200 (rush +$15 / +$15 / +$40) — usually 3–7 days depending on the tier.'
where lower(trim(question)) = lower(trim('How long does mixing / mastering take?'));
