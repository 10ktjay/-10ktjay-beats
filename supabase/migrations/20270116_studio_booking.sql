-- Studio booking system: orders, calendar, delivery, revisions, agreements, settings.
-- Additive and idempotent. All new tables are service-role only.
-- Targeted copy updates: podcast turnaround and deposit policy FAQ text.

create table if not exists public.studio_orders (
  order_id uuid primary key references public.bookings (id) on delete cascade,
  user_id uuid,
  client_name text not null default '',
  client_email text not null,
  project_title text not null default '',
  package_id text not null default '',
  package_name text not null default '',
  category text not null default 'mix',
  payment_option text not null default 'deposit' check (payment_option in ('deposit', 'full')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'deposit_paid', 'paid_in_full', 'cancelled')),
  line_items jsonb not null default '[]'::jsonb,
  subtotal_cents integer not null default 0,
  discount_cents integer not null default 0,
  promo_code text,
  total_cents integer not null default 0 check (total_cents >= 0),
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  amount_paid_cents integer not null default 0 check (amount_paid_cents >= 0),
  paid_at timestamptz,
  paid_in_full_at timestamptz,
  checkout_session_id text,
  balance_session_id text,
  receipt_url text,
  balance_receipt_url text,
  turnaround_label text,
  revisions_label text,
  revisions_included integer not null default 0,
  revision_rounds integer not null default 0,
  extra_revision_cents integer not null default 2500,
  invoice_notes jsonb not null default '[]'::jsonb,
  desired_date text,
  session_start timestamptz,
  session_end timestamptz,
  timezone text not null default 'America/New_York',
  schedule_conflict boolean not null default false,
  calendar_sequence integer not null default 0,
  meeting_needed boolean not null default false,
  meeting_platform text check (meeting_platform is null or meeting_platform in ('Zoom', 'Riverside', 'Microsoft Teams', 'Google Meet', 'Phone', 'Other')),
  meeting_url text,
  meeting_note text,
  preview_file_key text,
  preview_file_name text,
  preview_content_type text,
  final_file_key text,
  final_file_name text,
  final_email_sent_at timestamptz,
  balance_link_sent_at timestamptz,
  balance_reminder_sent_at timestamptz,
  confirmation_sent_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  token_nonce text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists studio_orders_user_idx on public.studio_orders (user_id);
create index if not exists studio_orders_email_idx on public.studio_orders (client_email);
create index if not exists studio_orders_session_idx on public.studio_orders (session_start);

create table if not exists public.booking_calendar_settings (
  id text primary key default 'main' check (id = 'main'),
  enabled boolean not null default true,
  timezone text not null default 'America/New_York',
  weekly_hours jsonb not null default '[]'::jsonb,
  min_notice_hours integer not null default 24 check (min_notice_hours between 0 and 720),
  buffer_minutes integer not null default 30 check (buffer_minutes between 0 and 480),
  slot_minutes integer not null default 30 check (slot_minutes between 15 and 480),
  horizon_days integer not null default 60 check (horizon_days between 7 and 180),
  updated_at timestamptz not null default now()
);

create table if not exists public.booking_blocked_dates (
  blocked_date date primary key,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.booking_slots (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.studio_orders (order_id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  blocked_until timestamptz not null,
  status text not null default 'held' check (status in ('held', 'confirmed', 'released')),
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint booking_slots_range check (ends_at > starts_at and blocked_until >= ends_at),
  constraint booking_slots_no_overlap exclude using gist (tstzrange(starts_at, blocked_until, '[)') with &&) where (status in ('held', 'confirmed'))
);
create index if not exists booking_slots_starts_idx on public.booking_slots (starts_at);

create table if not exists public.revision_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.studio_orders (order_id) on delete cascade,
  author_role text not null check (author_role in ('client', 'admin')),
  author_name text not null default '',
  timestamp_seconds integer not null default 0 check (timestamp_seconds >= 0),
  note_text text not null check (char_length(note_text) between 1 and 2000),
  resolved boolean not null default false,
  submitted_at timestamptz,
  round integer,
  created_at timestamptz not null default now()
);
create index if not exists revision_notes_order_idx on public.revision_notes (order_id, created_at);

create table if not exists public.service_agreements (
  version text primary key,
  title text not null,
  body_markdown_or_html text not null,
  effective_at timestamptz not null default now(),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists service_agreements_one_active on public.service_agreements (is_active) where is_active;

create table if not exists public.agreement_acceptances (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.studio_orders (order_id) on delete restrict,
  agreement_version text not null references public.service_agreements (version) on delete restrict,
  accepted_by_name text not null,
  accepted_by_email text not null,
  accepted_at timestamptz not null default now(),
  ip_address text,
  user_agent text,
  agreement_snapshot_hash text not null
);
create index if not exists agreement_acceptances_version_idx on public.agreement_acceptances (agreement_version);

create table if not exists public.studio_booking_settings (
  id text primary key default 'main' check (id = 'main'),
  config jsonb not null default '{}'::jsonb,
  token_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  updated_at timestamptz not null default now()
);

create table if not exists public.studio_service_overrides (
  service_id text primary key,
  save_badge numeric(10,2) check (save_badge is null or save_badge >= 0),
  promo_badge text,
  turnaround_label text,
  revisions_label text,
  sale_price numeric(10,2) check (sale_price is null or sale_price >= 1),
  updated_at timestamptz not null default now()
);

create table if not exists public.studio_client_prefs (
  user_id uuid primary key,
  contact_name text,
  phone text,
  preferred_platform text,
  email_reminders boolean not null default true,
  email_revision_replies boolean not null default true,
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['studio_orders','booking_calendar_settings','booking_blocked_dates','booking_slots','revision_notes','service_agreements','agreement_acceptances','studio_booking_settings','studio_service_overrides','studio_client_prefs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

insert into public.studio_booking_settings (id) values ('main') on conflict (id) do nothing;

insert into public.booking_calendar_settings (id, weekly_hours) values ('main', '[
{"open":false,"start":"12:00","end":"18:00"},
{"open":true,"start":"12:00","end":"20:00"},
{"open":true,"start":"12:00","end":"20:00"},
{"open":true,"start":"12:00","end":"20:00"},
{"open":true,"start":"12:00","end":"20:00"},
{"open":true,"start":"12:00","end":"20:00"},
{"open":true,"start":"12:00","end":"18:00"}
]'::jsonb) on conflict (id) do nothing;

insert into public.service_agreements (version, title, body_markdown_or_html, effective_at, is_active)
select '1.0', '10K Underground Studio Service Agreement', $agreement$This agreement is between you ("Client") and 10K UNDERGROUNDMIX ("Studio") for the studio service you book on 10kundergroundmix.com.

## 1. Deposits are non-refundable
Every Video & clips, Mixing & mastering, and Podcast Editing booking requires a 50% deposit at checkout. You may choose to pay in full instead. All 50% deposits are strictly non-refundable under any circumstances (no refunds on cancellations, reschedules, or no-shows). If you pay in full, the first 50% is treated as the deposit and is equally non-refundable. The unearned half is returned if you cancel at least 72 hours before the booked date and work has not started. Rush fees are refundable when the Studio misses the rush window.

## 2. Balance due before release
Remaining 50% balance is due upon completion before final files are unlocked; final files are retained in R2 for 30 days after full payment. The Studio may hold final files until the balance is paid in full.

## 3. Preview-only streaming
Before the balance is paid, the Studio may share a preview for streaming only. You may not download, record, copy, publish, or distribute a preview. Rights to use the final files begin only after full payment.

## 4. Client footage and files
You supply all audio, stems, footage, and other source material. Video and podcast services edit client-supplied footage only and do not include on-location filming. Turnaround begins once the deposit is paid and all required files have arrived. Keep your own backup of everything you send.

## 5. Podcast turnaround
Standard turnaround is up to 5–10 business days across all Podcast Editing tiers (audio-only, video-only, and bundles). Turnaround for other services is shown on each package at booking.

## 6. Revisions
Each package includes the number of revisions shown at booking. Send all notes for a round together through your booking page. Extra revisions are +$25.00 each, or the price shown at booking. New material or a change of direction after work starts may be quoted as a new project.

## 7. Queue Skip vs. Rush
Queue Skip moves your files to the front of the intake queue only and does not shorten the turnaround clock on its own. Rush Turnaround is a separate add-on for faster delivery. Select both for front-of-line intake and faster delivery.

## 8. 30-day file retention
Final files are retained in R2 storage for 30 days after full payment. Download and back them up within that window. The Studio is not responsible for files that are no longer available afterward.

## 9. Scheduling and calls
Session times are in Eastern Time (America/New_York). Calls are optional. The Studio may reschedule a session with notice when needed.

## 10. Client rights and licensing warranty
You warrant that you own or have licensed all music, samples, beats, footage, images, logos, voices, and likenesses in the material you provide, and that you have permission from everyone who appears or is heard in it. Studio services do not include copyright or sample clearance. You are responsible for claims arising from material you supply.

## 11. Electronic signature
By checking the agreement box and typing your full legal name, you sign this agreement electronically. The Studio records the agreement version, your name, email, the time, your IP address, and your browser details as proof of acceptance.$agreement$, '2026-12-30T05:00:00Z', true
where not exists (select 1 from public.service_agreements);

-- Podcast turnaround (only rows still on the original defaults).
update public.podcast_tiers set days = 5, days_max = 10, updated_at = now()
where (tier_group = 'audio' and days = 2 and days_max = 3) or (tier_group in ('video', 'bundle') and days = 3 and days_max = 5);

update public.podcast_settings
set checklist = (
  select jsonb_agg(case when item->>'text' = 'Standard 2–3 business days on audio-only, 3–5 business days on video/bundles (varies by length). Extra revisions +$25.00.' then jsonb_set(item, '{text}', to_jsonb('Up to 5–10 business days across all Podcast Editing tiers (audio-only, video-only, and bundles). Extra revisions +$25.00.'::text)) else item end order by ord)
  from jsonb_array_elements(checklist) with ordinality as e(item, ord)
), updated_at = now()
where id = 'main' and checklist @> jsonb_build_array(jsonb_build_object('text', 'Standard 2–3 business days on audio-only, 3–5 business days on video/bundles (varies by length). Extra revisions +$25.00.'::text));

update public.faqs set answer = replace(answer, 'Turnaround is 2–3 business days for audio and 3–5 for video and bundles.', 'Turnaround is up to 5–10 business days on every tier. Book with a 50% deposit or pay in full. All 50% deposits are strictly non-refundable under any circumstances (no refunds on cancellations, reschedules, or no-shows). Remaining 50% balance is due upon completion before final files are unlocked; final files are retained in R2 for 30 days after full payment.'), updated_at = now()
where answer like '%' || 'Turnaround is 2–3 business days for audio and 3–5 for video and bundles.' || '%';

update public.faqs set answer = replace(answer, 'Studio booking deposits follow /refund-policy.', 'All 50% deposits are strictly non-refundable under any circumstances (no refunds on cancellations, reschedules, or no-shows). Full policy at /refund-policy.'), updated_at = now()
where answer like '%Studio booking deposits follow /refund-policy.%';

update public.faqs set answer = answer || ' ' || 'Remaining 50% balance is due upon completion before final files are unlocked; final files are retained in R2 for 30 days after full payment.', updated_at = now()
where answer = 'Beat files appear on the confirmation screen and in Account downloads. Studio bookings check out with a 50% deposit or pay-in-full, then you send files from Book Me.';

notify pgrst, 'reload schema';
