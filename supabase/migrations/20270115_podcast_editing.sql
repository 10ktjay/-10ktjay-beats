-- Podcast Editing catalog, copy, and booking details.
-- Additive and idempotent: existing rows are never changed. Service-role only.

create table if not exists public.podcast_tiers (
  id text primary key check (id like 'podcast-%'),
  tier_group text not null check (tier_group in ('video', 'audio', 'bundle')),
  minutes integer not null check (minutes > 0),
  title text not null,
  description text not null default '',
  price numeric(10,2) not null check (price >= 1),
  days integer not null check (days >= 1),
  days_max integer not null,
  revisions integer not null default 1 check (revisions >= 0),
  rush numeric(10,2) not null default 0 check (rush >= 0),
  rush_enabled boolean not null default true,
  queue_skip_enabled boolean not null default true,
  is_popular boolean not null default false,
  savings_mode text not null default 'off' check (savings_mode in ('auto', 'custom', 'off')),
  savings_custom numeric(10,2) not null default 0 check (savings_custom >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint podcast_tiers_days_range check (days_max >= days)
);

create table if not exists public.podcast_settings (
  id text primary key default 'main' check (id = 'main'),
  intro text not null default '',
  checklist jsonb not null default '[]'::jsonb,
  queue_skip_enabled boolean not null default true,
  rush_enabled boolean not null default true,
  faq_id uuid references public.faqs (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists podcast_settings_faq_id_idx on public.podcast_settings (faq_id);

create table if not exists public.podcast_booking_details (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  tier_id text not null,
  tier_group text not null check (tier_group in ('video', 'audio', 'bundle')),
  turnaround_label text,
  revisions integer,
  desired_date text,
  base_cents integer not null default 0,
  rush_cents integer not null default 0,
  queue_skip_cents integer not null default 0,
  extra_revision_cents integer not null default 0,
  savings_cents integer not null default 0,
  extra_link text,
  amount_paid_cents integer,
  paid_at timestamptz,
  stripe_session_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.podcast_tiers enable row level security;
alter table public.podcast_settings enable row level security;
alter table public.podcast_booking_details enable row level security;

revoke all on public.podcast_tiers, public.podcast_settings, public.podcast_booking_details from anon, authenticated;
grant select, insert, update, delete on public.podcast_tiers, public.podcast_settings, public.podcast_booking_details to service_role;

insert into public.podcast_tiers
  (id, tier_group, minutes, title, description, price, days, days_max, revisions, rush, is_popular, savings_mode, sort_order)
values
  ('podcast-video-30', 'video', 30, 'Up to 30 min', 'Cuts
Dead-air cleanup
Audio sync', 100, 3, 5, 1, 30, false, 'off', 0),
  ('podcast-video-60', 'video', 60, 'Up to 60 min', 'Single or multi-cam sync
Cuts
Audio sync', 175, 3, 5, 1, 50, false, 'off', 1),
  ('podcast-video-90', 'video', 90, 'Up to 90 min / Multicam', 'Multicam sync
Cuts
Audio sync', 250, 3, 5, 2, 70, false, 'off', 2),
  ('podcast-audio-30', 'audio', 30, 'Up to 30 min', 'Noise, hum, and click removal
Dialogue leveling
EQ and de-essing
Loudness mastering', 45, 2, 3, 1, 15, false, 'off', 3),
  ('podcast-audio-60', 'audio', 60, 'Up to 60 min', 'Noise, hum, and click removal
Dialogue leveling
EQ and de-essing
Loudness mastering', 90, 2, 3, 1, 30, false, 'off', 4),
  ('podcast-audio-90', 'audio', 90, 'Up to 90 min / Multitrack', 'Noise, hum, and click removal
Dialogue leveling
EQ and de-essing
Loudness mastering', 135, 2, 3, 2, 40, false, 'off', 5),
  ('podcast-bundle-30', 'bundle', 30, 'Up to 30 min', 'Video cuts, dead-air cleanup, and audio sync
Noise, hum, and click removal
Dialogue leveling, EQ, and de-essing
Loudness mastering', 130, 3, 5, 1, 40, false, 'auto', 6),
  ('podcast-bundle-60', 'bundle', 60, 'Up to 60 min', 'Single or multi-cam sync, cuts, and audio sync
Noise, hum, and click removal
Dialogue leveling, EQ, and de-essing
Loudness mastering', 240, 3, 5, 1, 70, true, 'auto', 7),
  ('podcast-bundle-90', 'bundle', 90, 'Up to 90 min', 'Multicam sync, cuts, and audio sync
Noise, hum, and click removal
Dialogue leveling, EQ, and de-essing
Loudness mastering', 345, 3, 5, 2, 100, false, 'auto', 8)
on conflict (id) do nothing;

insert into public.podcast_settings (id, intro, checklist)
values ('main', 'Book video editing only, audio cleanup only, or bundle both to save — client footage required for video (no shoot included).', '[{"label":"Audio","text":"Export WAV or high-bitrate MP3 (48 kHz preferred); name files clearly (Host, Guest, Mic 1, etc.) and zip them (recommended), or share a Google Drive / Dropbox / WeTransfer link."},{"label":"Video","text":"Client-supplied footage required (no on-location shoot included); share raw camera files and any separate audio tracks via Google Drive / Dropbox / WeTransfer."},{"label":"Turnaround & Revisions","text":"Standard 2–3 business days on audio-only, 3–5 business days on video/bundles (varies by length). Extra revisions +$25.00."},{"label":"Queue Skip vs. Rush","text":"Queue Skip ($30.00) moves files to the front of the intake queue only and does not shorten the turnaround clock on its own. Rush Turnaround is a separate add-on; select both for front-of-line intake and faster delivery."}]'::jsonb)
on conflict (id) do nothing;

insert into public.faqs (question, answer, category, is_active, sort_order)
select 'How does Podcast Editing work?', 'Flat rates for up to 30 / 60 / 90 min: video only $100 / $175 / $250, audio cleanup & mastering only $45 / $90 / $135, or both bundled for $130 / $240 / $345. Video needs your own footage (no shoot included). Send WAV audio, zipped, or a Drive / Dropbox / WeTransfer link. Turnaround is 2–3 business days for audio and 3–5 for video and bundles. Queue Skip ($30) only moves you up the intake queue; Rush Turnaround is a separate add-on for faster delivery. Confused before you book? Use Contact.', 'mixing-bookings', true,
  coalesce((select max(sort_order) from public.faqs), -1) + 1
where not exists (select 1 from public.faqs where question = 'How does Podcast Editing work?')
  and not exists (select 1 from public.podcast_settings where id = 'main' and faq_id is not null);

update public.podcast_settings
set faq_id = (select id from public.faqs where question = 'How does Podcast Editing work?' limit 1)
where id = 'main' and faq_id is null;

notify pgrst, 'reload schema';
