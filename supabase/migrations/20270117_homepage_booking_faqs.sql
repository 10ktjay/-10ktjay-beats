-- Homepage FAQ: reflect per-package revisions and the booking page delivery flow.
-- Replaces only the outdated sentences, so owner edits elsewhere are kept.

update public.faqs
set answer = replace(answer, 'Packages include 2–3 revisions. Extra revision is +$25.00 at booking. Send notes in one pass when you can.', 'Mixing and mastering include 2–3 revisions. Podcast Editing, video clips, and video editing include 1–2. Each package shows its count when you book. Extra revision is +$25.00 at booking. Send all notes for a round together from your booking page.'), updated_at = now()
where answer like '%Packages include 2–3 revisions. Extra revision is +$25.00 at booking. Send notes in one pass when you can.%';

update public.faqs
set answer = replace(answer, 'Studio bookings check out with a 50% deposit or pay-in-full, then you send files from Book Me.', 'For studio bookings, add your files when you book and check out with a 50% deposit or pay-in-full. Preview your work, request revisions, and download final files from My bookings or the link in your confirmation email.'), updated_at = now()
where answer like '%Studio bookings check out with a 50% deposit or pay-in-full, then you send files from Book Me.%';
