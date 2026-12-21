-- Security audit fixes (idempotent). Run in the Supabase SQL editor after older PASTE files.
-- Closes owner email spoofing, public master keys, promo-code reads, donation PII,
-- unauthenticated Q&A/story inserts, promo use races, and order webhook duplicates.
-- Does not change tip minimum ($1) or server-side checkout prices.

-- ---------------------------------------------------------------------------
-- 1) Profiles: clients cannot change email, role, or permissions
-- ---------------------------------------------------------------------------

create or replace function public.profiles_block_privileged_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'user';
    new.permissions := '{}'::jsonb;
    new.is_banned := false;
    new.banned_reason := null;
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    if new.membership_tier is null or lower(new.membership_tier) not in ('free') then
      new.membership_tier := 'free';
    end if;
    if auth.jwt() ->> 'email' is not null then
      new.email := lower(auth.jwt() ->> 'email');
    end if;
    return new;
  end if;

  if new.email is distinct from old.email then
    raise exception 'Email can only be updated by the server.';
  end if;

  if new.membership_tier is distinct from old.membership_tier
     or new.role is distinct from old.role
     or coalesce(new.permissions::text, '') is distinct from coalesce(old.permissions::text, '')
     or new.is_banned is distinct from old.is_banned
     or coalesce(new.banned_reason, '') is distinct from coalesce(old.banned_reason, '')
     or coalesce(new.stripe_customer_id, '') is distinct from coalesce(old.stripe_customer_id, '')
     or coalesce(new.stripe_subscription_id, '') is distinct from coalesce(old.stripe_subscription_id, '')
  then
    raise exception 'Privileged profile fields can only be updated by the server (service role).';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_block_privileged_updates on public.profiles;
create trigger profiles_block_privileged_updates
  before insert or update on public.profiles
  for each row
  execute function public.profiles_block_privileged_updates();

-- Bootstrap the master owner role from the auth email stored on the profile.
-- The app no longer treats profiles.email as an owner credential.
update public.profiles
set role = 'owner', updated_at = now()
where lower(email) = 'toryg54@gmail.com'
  and lower(coalesce(role, '')) is distinct from 'owner';

-- ---------------------------------------------------------------------------
-- 2) Uploads: anon cannot read master keys
-- ---------------------------------------------------------------------------

create or replace function public.uploads_strip_master_keys()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.metadata is not null then
    new.metadata := new.metadata
      - 'file_r2_key'
      - 'file_url'
      - 'fileUrl'
      - 'master_url'
      - 'download_url';
  end if;
  if new.r2_key is not null
     and new.preview_url is not null
     and position(new.r2_key in new.preview_url) > 0
     and coalesce(new.metadata ->> 'preview_r2_key', '') is distinct from new.r2_key
     and coalesce(new.metadata ->> 'preview_r2_key', '') = ''
  then
    new.preview_url := null;
  end if;
  return new;
end;
$$;

drop trigger if exists uploads_strip_master_keys on public.uploads;
create trigger uploads_strip_master_keys
  before insert or update on public.uploads
  for each row
  execute function public.uploads_strip_master_keys();

update public.uploads
set
  metadata = coalesce(metadata, '{}'::jsonb)
    - 'file_r2_key' - 'file_url' - 'fileUrl' - 'master_url' - 'download_url',
  preview_url = case
    when r2_key is not null
      and preview_url is not null
      and position(r2_key in preview_url) > 0
      and coalesce(metadata ->> 'preview_r2_key', '') = ''
    then null
    else preview_url
  end
where metadata ?| array['file_r2_key', 'file_url', 'fileUrl', 'master_url', 'download_url']
   or (r2_key is not null and preview_url is not null and position(r2_key in preview_url) > 0);

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'uploads'
  ) then
    execute 'revoke select on table public.uploads from anon, authenticated';
    execute $g$
      grant select (
        id, uploader_id, kind, title, cover_url, preview_url, status, sort_order, created_at
      ) on table public.uploads to anon, authenticated
    $g$;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Promo codes: no public read. Atomic reserve / release.
-- ---------------------------------------------------------------------------

drop policy if exists "Anyone can read active promo codes" on public.promo_codes;

create or replace function public.reserve_promo_use(promo_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_id uuid;
begin
  update public.promo_codes
  set uses_count = coalesce(uses_count, 0) + 1,
      updated_at = now()
  where id = promo_id
    and coalesce(is_active, true) = true
    and (expires_at is null or expires_at > now())
    and (max_uses is null or max_uses <= 0 or coalesce(uses_count, 0) < max_uses)
  returning id into updated_id;
  return updated_id is not null;
end;
$$;

create or replace function public.release_promo_use(promo_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.promo_codes
  set uses_count = greatest(coalesce(uses_count, 0) - 1, 0),
      updated_at = now()
  where id = promo_id;
end;
$$;

revoke all on function public.reserve_promo_use(uuid) from public, anon, authenticated;
revoke all on function public.release_promo_use(uuid) from public, anon, authenticated;
grant execute on function public.reserve_promo_use(uuid) to service_role;
grant execute on function public.release_promo_use(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Donations: public columns only
-- ---------------------------------------------------------------------------

drop policy if exists "Anyone can read public tip shoutouts" on public.donations;
create policy "Anyone can read public tip shoutouts"
  on public.donations for select
  to anon, authenticated
  using (
    status = 'paid'
    and shoutout_public = true
    and shoutout_hidden = false
  );

revoke select on table public.donations from anon, authenticated;
grant select (
  id, amount_cents, donor_name, message, created_at, status, shoutout_public, shoutout_hidden
) on table public.donations to anon, authenticated;

drop view if exists public.donations_public;
create view public.donations_public
with (security_invoker = true) as
select id, amount_cents, donor_name, message, created_at
from public.donations
where status = 'paid'
  and shoutout_public = true
  and coalesce(shoutout_hidden, false) = false;

grant select on public.donations_public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Q&A and stories: no anonymous insert
-- ---------------------------------------------------------------------------

drop policy if exists "Anyone can insert QA" on public.qa_questions;
drop policy if exists "Anyone can insert stories" on public.anonymous_stories;

-- ---------------------------------------------------------------------------
-- 6) Site settings: hide inbox addresses from anon
-- ---------------------------------------------------------------------------

drop view if exists public.site_settings_public;
create view public.site_settings_public
with (security_invoker = false) as
select
  id,
  (coalesce(settings, '{}'::jsonb) - 'notify_email' - 'reply_email') as settings,
  updated_at
from public.site_settings;

revoke select on table public.site_settings from anon, authenticated;
grant select on public.site_settings_public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7) Orders: one row per order number. Webhook event ids.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'orders'
  ) and not exists (
    select 1 from public.orders
    where order_number is not null
    group by order_number
    having count(*) > 1
  ) then
    execute 'create unique index if not exists orders_order_number_uidx on public.orders (order_number)';
  end if;
end $$;

create table if not exists public.stripe_events (
  id text primary key,
  type text,
  created_at timestamptz not null default now()
);

alter table public.stripe_events enable row level security;

notify pgrst, 'reload schema';
