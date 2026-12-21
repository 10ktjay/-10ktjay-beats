-- WEB-27: newsletter_promo_codes — 24h single-use codes (service-role only)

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

create unique index if not exists newsletter_promo_codes_code_uidx
  on public.newsletter_promo_codes (code);

create index if not exists newsletter_promo_codes_email_idx
  on public.newsletter_promo_codes (lower(email), created_at desc);

create index if not exists newsletter_promo_codes_expires_idx
  on public.newsletter_promo_codes (expires_at)
  where is_used = false;

alter table public.newsletter_promo_codes enable row level security;

notify pgrst, 'reload schema';
