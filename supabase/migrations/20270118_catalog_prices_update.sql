-- Idempotent service catalog price & bundle refresh (single source of truth).
-- Updates service_packages, podcast_tiers, and pricing FAQs only.
-- Never alters amounts on existing historical bookings or orders.

-- 1. Mixing & Mastering base tiers, Track Packs, Video Clips, and Complete Release Bundle
insert into public.service_packages (id, category, name, price, days, days_max, rush, summary, includes, is_active, sort_order)
values
  (
    'stereo',
    'mix',
    'Mastering Only',
    75,
    2,
    3,
    50,
    'Final loudness & polish on a finished stereo mix.',
    jsonb_build_array(
      'What to send: finished stereo WAV (no clipping, ~-6dB headroom recommended).',
      'Delivery ZIP via email: final mastered WAV + 320kbps MP3.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 2–3 business days.'
    ),
    true,
    0
  ),
  (
    'vocal',
    'mix',
    'Vocal Mix',
    150,
    3,
    5,
    50,
    'Vocals mixed over a 2-track beat (no beat stems).',
    jsonb_build_array(
      'What to send: 2-track beat + lead/ad-lib vocal tracks.',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 3–5 business days.'
    ),
    true,
    1
  ),
  (
    'full-mix',
    'mix',
    'Full Mix Only',
    200,
    5,
    7,
    50,
    'Full multitrack mix (vocals + beat stems), no master.',
    jsonb_build_array(
      'What to send: full tracked-out stems (vocals + beat stems).',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 5–7 business days.'
    ),
    true,
    2
  ),
  (
    'stem',
    'mix',
    'Full Mix + Master',
    275,
    5,
    7,
    50,
    'Full multitrack mix + final master.',
    jsonb_build_array(
      'What to send: full tracked-out stems (vocals + beat stems).',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 5–7 business days.'
    ),
    true,
    3
  ),
  (
    'album',
    'mix',
    '10-Track Album Mix & Master',
    2000,
    21,
    28,
    350,
    '10-track album mixed & mastered. +$200.00 per additional track.',
    jsonb_build_array(
      'What to send: full tracked-out stems (vocals + beat stems) for a 10-track album (+$200.00 per additional track).',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 3–4 weeks, schedule confirmed after files arrive.'
    ),
    true,
    6
  ),
  -- 2. Track Packs (exact fixed totals)
  (
    'stereo-3',
    'mix',
    'Mastering Only · 3-Track Pack',
    190,
    7,
    14,
    50,
    '3-Track Pack for Mastering Only. Save $35. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: finished stereo WAV (no clipping, ~-6dB headroom recommended).',
      'Delivery ZIP via email: final mastered WAV + 320kbps MP3.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    7
  ),
  (
    'stereo-5',
    'mix',
    'Mastering Only · 5-Track EP',
    300,
    7,
    14,
    50,
    '5-Track EP for Mastering Only. Save $75. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: finished stereo WAV (no clipping, ~-6dB headroom recommended).',
      'Delivery ZIP via email: final mastered WAV + 320kbps MP3.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    8
  ),
  (
    'vocal-3',
    'mix',
    'Vocal Mix · 3-Track Pack',
    380,
    7,
    14,
    50,
    '3-Track Pack for Vocal Mix. Save $70. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: 2-track beat + lead/ad-lib vocal tracks.',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    9
  ),
  (
    'vocal-5',
    'mix',
    'Vocal Mix · 5-Track EP',
    600,
    7,
    14,
    50,
    '5-Track EP for Vocal Mix. Save $150. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: 2-track beat + lead/ad-lib vocal tracks.',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    10
  ),
  (
    'full-mix-3',
    'mix',
    'Full Mix Only · 3-Track Pack',
    510,
    7,
    14,
    50,
    '3-Track Pack for Full Mix Only. Save $90. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: full tracked-out stems (vocals + beat stems).',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    11
  ),
  (
    'full-mix-5',
    'mix',
    'Full Mix Only · 5-Track EP',
    800,
    7,
    14,
    50,
    '5-Track EP for Full Mix Only. Save $200. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: full tracked-out stems (vocals + beat stems).',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    12
  ),
  (
    'stem-3',
    'mix',
    'Full Mix + Master · 3-Track Pack',
    700,
    7,
    14,
    50,
    '3-Track Pack for Full Mix + Master. Save $125. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: full tracked-out stems (vocals + beat stems).',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    13
  ),
  (
    'stem-5',
    'mix',
    'Full Mix + Master · 5-Track EP',
    1100,
    7,
    14,
    50,
    '5-Track EP for Full Mix + Master. Save $275. Same project — redeem within 30 days.',
    jsonb_build_array(
      'What to send: full tracked-out stems (vocals + beat stems).',
      'Delivery ZIP via email: final WAV + 320kbps MP3, instrumental, and show mix, plus unmastered stereo WAV.',
      'Revisions: 2–3 revisions per track.',
      'Turnaround: 7–14 business days. Same project — redeem within 30 days.'
    ),
    true,
    14
  ),
  -- 3. Video Clips
  (
    'clip-single',
    'video',
    'Single Video Clip',
    25,
    3,
    null,
    15,
    'One vertical video clip with captions and a platform-ready export.',
    jsonb_build_array('Captions / text overlays', 'Platform-ready export', '1 revision'),
    true,
    10
  ),
  (
    'clip-6',
    'video',
    '6-Clip Pack',
    120,
    5,
    null,
    15,
    'Six 9:16 video clips — save $30 vs buying singles at $25 each.',
    jsonb_build_array('6 video clip cuts', 'Captions / text overlays', 'Platform-ready exports', '1 revision'),
    true,
    11
  ),
  (
    'clip-20',
    'video',
    '20-Clip Pack',
    350,
    7,
    null,
    40,
    'Twenty vertical clips for Reels, TikTok, and Shorts — save $150 vs $25 singles.',
    jsonb_build_array('20 video clip cuts', 'Captions / text overlays', 'Platform-ready exports', '1 revision'),
    true,
    12
  ),
  -- 5. Complete Release Bundle
  (
    'remote-drop',
    'bundle',
    'Complete Release Bundle',
    650,
    7,
    14,
    150,
    'Release pack: full mix + master, 1 client-footage video edit, and 5 clips. No on-location filming.',
    jsonb_build_array('Full Mix + Master', '1 Video Edit (client footage)', '5 Video Clips'),
    true,
    20
  )
on conflict (id) do update set
  name = excluded.name,
  price = excluded.price,
  days = excluded.days,
  days_max = excluded.days_max,
  rush = excluded.rush,
  summary = excluded.summary,
  includes = excluded.includes,
  updated_at = now();

-- 4. Podcast Editing tiers (standard turnaround Up to 5–10 business days on all tiers)
update public.podcast_tiers set price = 60,  days = 5, days_max = 10, updated_at = now() where id = 'podcast-audio-30';
update public.podcast_tiers set price = 100, days = 5, days_max = 10, updated_at = now() where id = 'podcast-audio-60';
update public.podcast_tiers set price = 150, days = 5, days_max = 10, updated_at = now() where id = 'podcast-audio-90';

update public.podcast_tiers set price = 125, days = 5, days_max = 10, updated_at = now() where id = 'podcast-video-30';
update public.podcast_tiers set price = 200, days = 5, days_max = 10, updated_at = now() where id = 'podcast-video-60';
update public.podcast_tiers set price = 300, days = 5, days_max = 10, updated_at = now() where id = 'podcast-video-90';

update public.podcast_tiers set price = 165, days = 5, days_max = 10, savings_mode = 'auto', updated_at = now() where id = 'podcast-bundle-30';
update public.podcast_tiers set price = 270, days = 5, days_max = 10, savings_mode = 'auto', updated_at = now() where id = 'podcast-bundle-60';
update public.podcast_tiers set price = 405, days = 5, days_max = 10, savings_mode = 'auto', updated_at = now() where id = 'podcast-bundle-90';

-- 5. Sync pricing FAQs (idempotent by question text)
update public.faqs
set
  answer = 'Single Video Clip $25 (about 3 days), 6-Clip Pack $120 (about 5 days, save $30), 20-Clip Pack $350 (about 7 days, save $150). Visualizer / Lyric Video $175 and Video Editing $225 are about 7 days, and the Complete Release Bundle is $650 (7–14 days). Delivery is a download ZIP. Rush fees are listed on each /book card. Confused before you book? Use Contact.',
  updated_at = now()
where question = 'How do video clips and editing work?';

update public.faqs
set
  answer = 'Flat rates for up to 30 / 60 / 90 min: video only $125 / $200 / $300, audio cleanup & mastering only $60 / $100 / $150, or both bundled for $165 / $270 / $405. Video needs your own footage (no shoot included). Send WAV audio, zipped, or a Drive / Dropbox / WeTransfer link. Turnaround is up to 5–10 business days on every tier. Book with a 50% deposit or pay in full. All 50% deposits are strictly non-refundable under any circumstances (no refunds on cancellations, reschedules, or no-shows). Remaining 50% balance is due upon completion before final files are unlocked; final files are retained in R2 for 30 days after full payment. Queue Skip ($30) only moves you up the intake queue; Rush Turnaround is a separate add-on for faster delivery. Confused before you book? Use Contact.',
  updated_at = now()
where question = 'How does Podcast Editing work?';
