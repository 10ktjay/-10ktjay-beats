-- Booking creative briefs: editing notes + ensure reference_url exists.
alter table public.bookings
  add column if not exists editing_notes text,
  add column if not exists reference_url text;

comment on column public.bookings.editing_notes is 'Video / clips / bundle editing brief from the client';
comment on column public.bookings.reference_url is 'Optional reference song or video link for sound/look';
comment on column public.bookings.mix_notes is 'Mixing & mastering notes from the client';
