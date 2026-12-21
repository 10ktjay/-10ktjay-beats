-- WEB-27: One-time newsletter promo codes (24h expiry). Idempotent. Safe to re-run.
-- Paste in Supabase SQL Editor. Service-role only — no public/authenticated policies.
-- Columns: email, code, discount (%), is_used, expires_at, stripe_promo_id

create table if not exists public.newsletter_promo_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  code text not null,
  discount numeric not null default 20,
  is_used boolean not null default false,
  expires_at timestamptz not null,
  stripe_promo_id text,
  created_at timestamptz not null default now()
);

-- Unique customer-facing codes
create unique index if not exists newsletter_promo_codes_code_uidx
  on public.newsletter_promo_codes (code);

-- Fast email lookup for "already issued" checks
create index if not exists newsletter_promo_codes_email_idx
  on public.newsletter_promo_codes (lower(email), created_at desc);

create index if not exists newsletter_promo_codes_expires_idx
  on public.newsletter_promo_codes (expires_at)
  where is_used = false;

alter table public.newsletter_promo_codes enable row level security;

-- No client policies: anon/authenticated cannot read or write.
-- App uses SUPABASE_SERVICE_ROLE_KEY for insert / validate / mark-used.

notify pgrst, 'reload schema';
