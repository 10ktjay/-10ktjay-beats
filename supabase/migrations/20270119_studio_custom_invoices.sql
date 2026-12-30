-- One-off custom invoices sent from /admin (Studio Booking & Orders/Bookings).
-- Each custom invoice creates its own bookings + studio_orders record (optionally linked
-- to an existing booking via linked_booking_id without altering historical booking amounts).

create table if not exists public.studio_custom_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  order_id uuid not null unique references public.studio_orders(order_id) on delete cascade,
  linked_booking_id uuid references public.bookings(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  client_name text not null,
  client_email text not null,
  service_id text,
  title text not null,
  description text not null default '',
  total_cents integer not null check (total_cents >= 50),
  payment_mode text not null check (payment_mode in ('deposit', 'full')),
  initial_due_cents integer not null check (initial_due_cents >= 50),
  amount_paid_cents integer not null default 0 check (amount_paid_cents >= 0),
  status text not null default 'sent' check (status in ('sent', 'deposit_paid', 'paid_in_full', 'cancelled')),
  notes text not null default '',
  due_date date,
  turnaround_note text not null default '',
  checkout_session_id text,
  checkout_url text,
  checkout_expires_at timestamptz,
  balance_session_id text,
  balance_checkout_url text,
  balance_expires_at timestamptz,
  receipt_url text,
  balance_receipt_url text,
  sent_at timestamptz not null default now(),
  last_sent_at timestamptz not null default now(),
  resend_count integer not null default 0,
  deposit_paid_at timestamptz,
  paid_in_full_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_studio_custom_invoices_status
  on public.studio_custom_invoices (status, created_at desc);

create index if not exists idx_studio_custom_invoices_email
  on public.studio_custom_invoices (client_email);

create index if not exists idx_studio_custom_invoices_user
  on public.studio_custom_invoices (user_id)
  where user_id is not null;

create index if not exists idx_studio_custom_invoices_linked
  on public.studio_custom_invoices (linked_booking_id)
  where linked_booking_id is not null;

alter table public.studio_custom_invoices enable row level security;

-- Service role only (matches studio_orders / studio_audit_log). No public policies.
notify pgrst, 'reload schema';
