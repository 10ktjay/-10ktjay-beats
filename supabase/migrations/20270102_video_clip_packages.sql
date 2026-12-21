-- WEB-82: Video clip packages + Video Editing rename (see PASTE_VIDEO_CLIP_PACKAGES.sql)
-- Idempotent. Does not overwrite orders, Stripe sessions, mix packages, or sale flags.

insert into public.service_packages (
  id, category, name, summary, includes, price, days, days_max, rush, sort_order, updated_at
)
values
  (
    'clip-single', 'video', 'Single Video Clip',
    'One vertical video clip with captions and a platform-ready export.',
    '["Captions / text overlays","Platform-ready export","1 revision"]'::jsonb,
    10, 3, null, 15, 5, now()
  ),
  (
    'clip-6', 'video', 'Buy 5, Get 1 Free (6 Clips)',
    'Six 9:16 video clips — pay for five, get the sixth free.',
    '["6 video clip cuts","Captions / text overlays","Platform-ready exports","1 revision"]'::jsonb,
    50, 5, null, 15, 6, now()
  ),
  (
    'clip-20', 'video', '20-Clip Pack',
    'Twenty vertical clips cut from your track and footage for Reels, TikTok, and Shorts.',
    '["20 video clip cuts","Captions / text overlays","Platform-ready exports","1 revision"]'::jsonb,
    175, 7, null, 40, 7, now()
  ),
  (
    'visualizer', 'video', 'Visualizer / Lyric Video',
    'Animated visualizer or lyric video synced to your finished mix.',
    '["Full-length visualizer or lyric cut","Brand-safe motion","1080p export","One revision"]'::jsonb,
    175, 7, null, 50, 8, now()
  ),
  (
    'edit-grade', 'video', 'Video Editing',
    'Remote edit using your client footage — no shoot included.',
    '["Assembly edit from your footage","Audio sync to your mix","Two revisions"]'::jsonb,
    225, 7, null, 60, 9, now()
  ),
  (
    'remote-drop', 'bundle', 'Complete Remote Drop Bundle',
    'Remote-only release pack: beat lease, mix & master, edit of your footage, plus five video clips. No on-location filming.',
    '["1 Beat Lease (Basic)","Mix & Master","Video Editing (client footage)","5 Video Clips"]'::jsonb,
    700, 7, 14, 150, 10, now()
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
  answer = 'Typical turnarounds (editable per package in OCC): Mastering ~2 days, Vocal Mix ~4 days, Full Mix+Master ~7 days, Full Review ~3 days, Full Album Mix & Master ~21 days. Rush is +$50 on Intermediate packages (listed on /book). Video clips and other video packages usually land in about 3–7 days depending on the tier.',
  updated_at = now()
where lower(trim(question)) = lower(trim('How long does mixing / mastering take?'));
