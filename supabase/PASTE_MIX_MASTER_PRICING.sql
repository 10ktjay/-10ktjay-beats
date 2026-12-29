-- Mix & Master Book Me cards: rename existing mix tiers, add Full Mix Only, add 3/5-track bundles.
-- Idempotent. Does not touch video packages, orders, Stripe sessions, sale_price_override, or is_active.
-- Existing single-tier prices stay as-is when the row already exists.

insert into public.service_packages (
  id, category, name, summary, includes, price, days, days_max, rush, sort_order, updated_at
)
values
  (
    'stereo', 'mix', 'Mastering Only',
    'Final loudness & polish on a finished stereo mix.',
    '["What to send: finished stereo WAV (no clipping, ~-6dB headroom recommended).","Delivery ZIP via email: final mastered WAV + 320kbps MP3.","Revisions: 2–3 revisions per track.","Turnaround: 2–3 business days."]'::jsonb,
    65, 2, 3, 50, 0, now()
  ),
  (
    'vocal', 'mix', 'Vocal Mix',
    'Vocals mixed over a 2-track beat (no beat stems).',
    '["What to send: 2-track beat + lead/ad-lib vocal tracks.","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 3–5 business days."]'::jsonb,
    125, 3, 5, 50, 1, now()
  ),
  (
    'full-mix', 'mix', 'Full Mix Only',
    'Full multitrack mix (vocals + beat stems), no master.',
    '["What to send: full tracked-out stems (vocals + beat stems).","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 5–7 business days."]'::jsonb,
    175, 5, 7, 50, 2, now()
  ),
  (
    'stem', 'mix', 'Full Mix + Master',
    'Full multitrack mix + final master.',
    '["What to send: full tracked-out stems (vocals + beat stems).","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 5–7 business days."]'::jsonb,
    225, 5, 7, 50, 3, now()
  ),
  (
    'album', 'mix', 'Full Album Mix & Master',
    'Full project (10+ tracks) mixed & mastered.',
    '["What to send: full tracked-out stems (vocals + beat stems) for the full project (10+ tracks).","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 3–4 weeks, schedule confirmed after files arrive."]'::jsonb,
    2000, 21, 28, 350, 4, now()
  ),
  (
    'stereo-3', 'mix', 'Mastering Only · 3-Track Pack',
    '3-Track Pack for Mastering Only. Save $30 (15% off). Same project — redeem within 90 days.',
    '["What to send: finished stereo WAV (no clipping, ~-6dB headroom recommended).","Delivery ZIP via email: final mastered WAV + 320kbps MP3.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    165, 7, 14, 50, 20, now()
  ),
  (
    'stereo-5', 'mix', 'Mastering Only · 5-Track EP',
    '5-Track EP for Mastering Only. Save $65 (20% off). Same project — redeem within 90 days.',
    '["What to send: finished stereo WAV (no clipping, ~-6dB headroom recommended).","Delivery ZIP via email: final mastered WAV + 320kbps MP3.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    260, 7, 14, 50, 21, now()
  ),
  (
    'vocal-3', 'mix', 'Vocal Mix · 3-Track Pack',
    '3-Track Pack for Vocal Mix. Save $56 (15% off). Same project — redeem within 90 days.',
    '["What to send: 2-track beat + lead/ad-lib vocal tracks.","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    319, 7, 14, 50, 22, now()
  ),
  (
    'vocal-5', 'mix', 'Vocal Mix · 5-Track EP',
    '5-Track EP for Vocal Mix. Save $125 (20% off). Same project — redeem within 90 days.',
    '["What to send: 2-track beat + lead/ad-lib vocal tracks.","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    500, 7, 14, 50, 23, now()
  ),
  (
    'full-mix-3', 'mix', 'Full Mix Only · 3-Track Pack',
    '3-Track Pack for Full Mix Only. Save $79 (15% off). Same project — redeem within 90 days.',
    '["What to send: full tracked-out stems (vocals + beat stems).","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    446, 7, 14, 50, 24, now()
  ),
  (
    'full-mix-5', 'mix', 'Full Mix Only · 5-Track EP',
    '5-Track EP for Full Mix Only. Save $175 (20% off). Same project — redeem within 90 days.',
    '["What to send: full tracked-out stems (vocals + beat stems).","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    700, 7, 14, 50, 25, now()
  ),
  (
    'stem-3', 'mix', 'Full Mix + Master · 3-Track Pack',
    '3-Track Pack for Full Mix + Master. Save $101 (15% off). Same project — redeem within 90 days.',
    '["What to send: full tracked-out stems (vocals + beat stems).","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    574, 7, 14, 50, 26, now()
  ),
  (
    'stem-5', 'mix', 'Full Mix + Master · 5-Track EP',
    '5-Track EP for Full Mix + Master. Save $225 (20% off). Same project — redeem within 90 days.',
    '["What to send: full tracked-out stems (vocals + beat stems).","Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV. Individual mixed stems available as a paid add-on.","Revisions: 2–3 revisions per track.","Turnaround: 7–14 business days. Same project — redeem within 90 days."]'::jsonb,
    900, 7, 14, 50, 27, now()
  )
on conflict (id) do update set
  category = excluded.category,
  name = excluded.name,
  summary = excluded.summary,
  includes = excluded.includes,
  days = excluded.days,
  days_max = excluded.days_max,
  rush = excluded.rush,
  sort_order = excluded.sort_order,
  updated_at = now()
where public.service_packages.id in ('stereo', 'vocal', 'stem', 'album');

-- New rows insert with the prices above. Re-running does not reset admin price edits on existing ids,
-- except the first insert. Copy/turnaround for the four existing mix tiers refresh; prices do not.
