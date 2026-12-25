-- Instant AI Master jobs + one free newsletter claim per email.
-- Service-role only. Do not apply from the app.

create table if not exists public.instant_master_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'paid',
  status text not null default 'uploaded',
  email text,
  email_hash text,
  ip_hash text,
  source_r2_key text not null,
  source_filename text,
  source_content_type text,
  source_bytes integer,
  master_r2_key text,
  provider_job_id text,
  stripe_session_id text,
  stripe_payment_intent text,
  error text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint instant_master_jobs_kind_check check (kind in ('paid', 'free', 'addon')),
  constraint instant_master_jobs_status_check check (
    status in ('uploaded', 'awaiting_payment', 'paid', 'processing', 'ready', 'failed')
  )
);

create index if not exists instant_master_jobs_session_idx
  on public.instant_master_jobs (stripe_session_id);

create index if not exists instant_master_jobs_pi_idx
  on public.instant_master_jobs (stripe_payment_intent);

create index if not exists instant_master_jobs_email_hash_idx
  on public.instant_master_jobs (email_hash, created_at desc);

alter table public.instant_master_jobs enable row level security;

create table if not exists public.free_master_claims (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  email_hash text not null,
  ip_hash text,
  status text not null default 'granted',
  source_r2_key text,
  master_r2_key text,
  job_id uuid references public.instant_master_jobs (id) on delete set null,
  granted_at timestamptz not null default now(),
  claimed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint free_master_claims_status_check check (
    status in ('granted', 'claimed', 'processing', 'ready', 'failed', 'blocked')
  )
);

create unique index if not exists free_master_claims_email_hash_uidx
  on public.free_master_claims (email_hash);

create index if not exists free_master_claims_ip_claimed_idx
  on public.free_master_claims (ip_hash, claimed_at desc);

alter table public.free_master_claims enable row level security;

notify pgrst, 'reload schema';
