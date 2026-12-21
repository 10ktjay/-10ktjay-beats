-- WEB-28: Newsletter subscribers for OCC Broadcast. Idempotent. Safe to re-run.
-- Paste in Supabase SQL Editor. Service-role only — no public/authenticated policies.
-- Columns: email, offer, unsubscribed, unsubscribe_token, created_at
-- App always stores email lowercased.

create table if not exists public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  offer text,
  unsubscribed boolean not null default false,
  unsubscribed_at timestamptz,
  unsubscribe_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.subscribers add column if not exists offer text;
alter table if exists public.subscribers add column if not exists unsubscribed boolean not null default false;
alter table if exists public.subscribers add column if not exists unsubscribed_at timestamptz;
alter table if exists public.subscribers add column if not exists unsubscribe_token uuid not null default gen_random_uuid();
alter table if exists public.subscribers add column if not exists created_at timestamptz not null default now();
alter table if exists public.subscribers add column if not exists updated_at timestamptz not null default now();

create unique index if not exists subscribers_email_uidx
  on public.subscribers (email);

create unique index if not exists subscribers_unsubscribe_token_uidx
  on public.subscribers (unsubscribe_token);

create index if not exists subscribers_active_idx
  on public.subscribers (created_at desc)
  where unsubscribed = false;

alter table public.subscribers enable row level security;

-- No client policies: anon/authenticated cannot read or write.
-- App uses SUPABASE_SERVICE_ROLE_KEY for upsert / list / mark-unsubscribed.

-- Backfill emails from newsletter promo signups (if that table exists)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'newsletter_promo_codes'
  ) then
    insert into public.subscribers (email, offer)
    select distinct lower(trim(email)), 'newsletter-promo'
    from public.newsletter_promo_codes
    where email is not null and length(trim(email)) > 3
    on conflict (email) do nothing;
  end if;
exception
  when others then
    raise notice 'subscribers backfill skipped: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
