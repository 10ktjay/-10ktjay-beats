-- Paste into Supabase → SQL Editor → Run (idempotent).
-- WEB-76: FAQ category column for OCC FAQ Manager + storefront grouping.
-- Does NOT wipe or replace existing FAQ rows.
-- Paste twin: supabase/migrations/20261231_faqs_category.sql

alter table if exists public.faqs
  add column if not exists category text not null default 'beats-licensing';

alter table if exists public.faqs
  drop constraint if exists faqs_category_check;

alter table if exists public.faqs
  add constraint faqs_category_check
  check (
    category in (
      'beats-licensing',
      'mixing-bookings',
      'reactions-community',
      'payments-support'
    )
  );

create index if not exists faqs_category_sort_idx
  on public.faqs (category, is_active, sort_order);

comment on column public.faqs.category is
  'FAQ group: beats-licensing | mixing-bookings | reactions-community | payments-support';

-- Optional empty-only seed (safe): inserts recommended 12 FAQs only when table has zero rows.
-- App seeds on first CMS read when empty. OCC "Load Recommended FAQs" upserts by question
-- (updates matches, appends missing, keeps custom). For a full wipe → 12 recommended set,
-- paste PASTE_FAQS_REPLACE_RECOMMENDED.sql or use OCC "Replace with Recommended".
insert into public.faqs (question, answer, category, is_active, sort_order)
select *
from (
  values
    (
      'What license do I need?',
      'Basic Lease (MP3) for smaller releases; Premium Lease (untagged 24-bit WAV + stems) for wider releases and DAW edits; Exclusive Rights for an exclusive instrumental license that pulls the beat from the store. Required credit “Prod. by 10KTJay”. Live prices live on /beats and in OCC Pricing.',
      'beats-licensing',
      true,
      0
    ),
    (
      'Why are previews tagged and only ~45 seconds?',
      'Storefront listening is a tagged preview window (about 45 seconds) so you can audition the beat without unlocking full delivery. After purchase you download the untagged lease files from Your studio — not the tagged preview stream.',
      'beats-licensing',
      true,
      1
    ),
    (
      'Can I upgrade my lease later?',
      'Yes. If you already hold a Basic or Premium lease on a beat that is still available, email 10ktjaybooking@gmail.com with your order number to upgrade toward Premium or Exclusive. You pay the difference against the current tier price (promo/sale rules may apply). Upgrades stop once Exclusive has sold.',
      'beats-licensing',
      true,
      2
    ),
    (
      'What happens when Exclusive sells?',
      'Once Exclusive Rights clear, that beat is marked sold and removed from lease sale. Non-exclusive leases bought earlier remain valid under their original terms; new Basic/Premium checkouts are blocked. If you need custom paper beyond the standard exclusive license, request it before checkout.',
      'beats-licensing',
      true,
      3
    ),
    (
      'Do Premium and Exclusive include stems?',
      'Yes. Premium Lease and Exclusive Rights include tracked-out stems plus untagged 24-bit WAV. Basic Lease is MP3 only. Stems import into Pro Tools, FL Studio, Ableton, Logic, Studio One, Cubase, and similar DAWs.',
      'beats-licensing',
      true,
      4
    ),
    (
      'How long does mixing / mastering take?',
      'Typical turnarounds (editable per package in OCC): Mastering ~2 days, Vocal Mix ~4 days, Full Mix+Master ~7 days, Full Review ~3 days, Full Album Mix & Master ~21 days. Rush is +$50 on Intermediate packages (listed on /book). Full Album rush is +$350.00. Video clips: Single $14, 6-Clip Pack $60, 20-Clip Pack $200 (rush +$15 / +$15 / +$40) — usually 3–7 days depending on the tier.',
      'mixing-bookings',
      true,
      5
    ),
    (
      'How many revisions are included?',
      'Intermediate Studio packages include 2–3 revision rounds (listed on each /book card). Need another pass after that? Add Extra revision (+$25) at booking, or ask before work continues. Send consolidated notes in one pass when you can — it keeps turnaround tight.',
      'mixing-bookings',
      true,
      6
    ),
    (
      'Can I book a custom beat?',
      'Yes. Use Contact or email 10ktjaybooking@gmail.com with references, BPM/key targets, deadline, and budget. Custom instrumentals are quoted separately from store leases; buyer-scoped custom prices can also be set in OCC when you already have a deal.',
      'mixing-bookings',
      true,
      7
    ),
    (
      'Is the Reactions map anonymous?',
      'You control what goes public. Reactions only appear on /react when you opt into a public pin. Q&A and Stories follow the same visibility rules — hidden or deleted items never show on the map. Anyone can submit. Tory still dips into free submissions sometimes. Patreon members get first dibs and help pick what hits the stream and the voting ballot. You don''t need a paid membership to join or participate — Patreon has a free option too. Everyone gets access to submit and hang out; paid members just get first dibs and priority voting. Discord: #music-beats-and-samples, #reaction-and-movie-picks, #qa-and-story-times, #anon-stories, #ballot-picks.',
      'reactions-community',
      true,
      8
    ),
    (
      'What is the Vault?',
      'Vault is the drops area for tagged tapes, freebies, and archive listens — separate from paid beat leases on /beats. Some vault items are free; others unlock with a one-off purchase. Community tiers live on Patreon, including a free option. Beat leases, mixing/mastering, and video editing bookings stay on 10kundergroundmix.com.',
      'reactions-community',
      true,
      9
    ),
    (
      'Where do my files go after checkout?',
      'Right after checkout, you''ll get instant access to your files on the confirmation screen and inside your Account downloads anytime. We also email you a receipt with a direct Download Your Files link—no oversized email attachments to worry about.',
      'payments-support',
      true,
      10
    ),
    (
      'What is the refund policy?',
      'Beat leases are final once files are delivered. Corrupt or wrong-file replacements: email 10ktjaybooking@gmail.com within 24 hours. Exclusive can be refunded only before the beat is marked sold and files are sent. Studio booking deposits follow the cancel windows on /refund-policy.',
      'payments-support',
      true,
      11
    )
) as seed(question, answer, category, is_active, sort_order)
where not exists (select 1 from public.faqs limit 1);
