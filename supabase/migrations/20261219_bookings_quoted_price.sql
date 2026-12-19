-- Persist quoted booking totals for deposit / pay-in-full math.
alter table public.bookings
  add column if not exists package_id text,
  add column if not exists quoted_price_cents integer,
  add column if not exists due_today_cents integer;

comment on column public.bookings.quoted_price_cents is 'Package price + rush in USD cents';
comment on column public.bookings.due_today_cents is 'Amount due at booking (50% deposit or full) in USD cents';
