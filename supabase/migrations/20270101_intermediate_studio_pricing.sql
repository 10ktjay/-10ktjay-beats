-- WEB-81: Intermediate Studio Tier pricing (see PASTE_INTERMEDIATE_STUDIO_PRICING.sql)
-- Idempotent. Does not overwrite per-beat prices, custom_beat_prices, orders, or custom packages.

insert into public.site_settings (id, settings, updated_at)
values ('main', '{}'::jsonb, now())
on conflict (id) do nothing;

update public.site_settings
set
  settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object(
    'license_basic', 39.99,
    'license_premium', 129.99,
    'license_exclusive', 750
  ),
  updated_at = now()
where id = 'main';

insert into public.service_packages (
  id, category, name, summary, includes, price, days, days_max, rush, sort_order, updated_at
)
values
  (
    'stereo', 'mix', 'Mastering',
    'Loudness, tone, and a clean master on a finished stereo mix.',
    '["Stereo WAV in (24-bit preferred)","Mastered WAV out","2–3 revisions"]'::jsonb,
    65, 2, null, 50, 0, now()
  ),
  (
    'vocal', 'mix', 'Vocal Mix',
    'Lead vocal production over your beat, then a finished master.',
    '["Vocal balance and effects","Mastered stereo WAV","2–3 revisions"]'::jsonb,
    125, 4, null, 50, 1, now()
  ),
  (
    'stem', 'mix', 'Full Mix+Master',
    'A full mix from stems (Pro Tools–friendly WAVs), printed and mastered for release.',
    '["Stem session mix","Mastered WAV print","2–3 revisions"]'::jsonb,
    225, 7, null, 50, 2, now()
  ),
  (
    'queue-skip', 'mix', 'Queue Skip',
    'Jump the Listen & React / studio intake queue for faster pickup.',
    '["Priority intake","Same-day queue bump when available","Reference link or notes"]'::jsonb,
    30, 1, null, 50, 3, now()
  ),
  (
    'full-review', 'mix', 'Full Review',
    'Detailed written notes on mix, arrangement, and release readiness.',
    '["Written feedback pass","Timestamped notes","2–3 revision rounds of notes"]'::jsonb,
    150, 3, null, 50, 4, now()
  ),
  (
    'clip-single', 'video', 'Short-Form Clip',
    'One vertical short-form cut with captions and a platform-ready export.',
    '["Captions / text overlays","Platform-ready export","2–3 revisions"]'::jsonb,
    80, 3, null, 50, 10, now()
  )
on conflict (id) do update set
  category = excluded.category,
  name = excluded.name,
  summary = excluded.summary,
  includes = excluded.includes,
  price = excluded.price,
  days = excluded.days,
  days_max = excluded.days_max,
  rush = excluded.rush,
  sort_order = excluded.sort_order,
  updated_at = now();

update public.faqs
set
  answer = 'Typical turnarounds (editable per package in OCC): Mastering ~2 days, Vocal Mix ~4 days, Full Mix+Master ~7 days, Full Review ~3 days, Full Album Mix & Master ~21 days. Rush is +$50 on Intermediate packages (listed on /book). Short-Form Clip and other video usually land in about 3–7 days depending on the tier.',
  updated_at = now()
where lower(trim(question)) = lower(trim('How long does mixing / mastering take?'));

update public.faqs
set
  answer = 'Intermediate Studio packages include 2–3 revision rounds (listed on each /book card). Need another pass after that? Add Extra revision (+$25) at booking, or ask before work continues. Send consolidated notes in one pass when you can — it keeps turnaround tight.',
  updated_at = now()
where lower(trim(question)) = lower(trim('How many revisions are included?'));
