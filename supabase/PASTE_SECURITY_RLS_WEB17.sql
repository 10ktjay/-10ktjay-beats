-- =============================================================================
-- WEB-17 security RLS hardening — paste into Supabase SQL Editor → Run
-- Idempotent. Complements existing PASTE_INTO_SUPABASE.sql policies.
-- Does NOT print or require secrets.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0) Enable RLS on every public table that may hold user/commerce data
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles',
    'orders',
    'activity_history',
    'bookings',
    'reactions',
    'qa_questions',
    'anonymous_stories',
    'uploads',
    'beats',
    'releases',
    'tracks',
    'video_previews',
    'ab_demos',
    'site_settings',
    'site_sections',
    'faqs',
    'service_packages',
    'promos',
    'subscribers',
    'contact_messages'
  ]
  loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = t
    ) then
      execute format('alter table public.%I enable row level security', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 1) Profiles: lock privileged columns from client UPDATE
--    Clients may edit display fields; membership/role/ban/stripe only via
--    service role (webhook + /api/account/membership).
-- ---------------------------------------------------------------------------

create or replace function public.profiles_block_privileged_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Authenticated JWT clients (auth.uid() set) cannot change privileged columns.
  -- Service-role writers typically have auth.uid() null and may update these fields.
  if auth.uid() is not null then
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
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_block_privileged_updates on public.profiles;
create trigger profiles_block_privileged_updates
  before update on public.profiles
  for each row
  execute function public.profiles_block_privileged_updates();

-- Ensure users can only update their own non-privileged profile row.
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2) Orders: remove client INSERT (Stripe webhook / service role only)
-- ---------------------------------------------------------------------------

drop policy if exists "Users insert own orders" on public.orders;

drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders"
  on public.orders for select
  to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete for authenticated/anon — service role bypasses RLS.

-- ---------------------------------------------------------------------------
-- 3) Uploads: public read published only; no client insert/update/delete
--    Admin Upload Center writes via service-role APIs.
-- ---------------------------------------------------------------------------

drop policy if exists "Authenticated insert uploads" on public.uploads;
drop policy if exists "Authenticated update uploads" on public.uploads;
drop policy if exists "Authenticated delete uploads" on public.uploads;
drop policy if exists "Authenticated read own uploads" on public.uploads;

drop policy if exists "Anyone read published uploads" on public.uploads;
create policy "Anyone read published uploads"
  on public.uploads for select
  to anon, authenticated
  using (status = 'published');

-- ---------------------------------------------------------------------------
-- 4) Beats: public read published only — schema-safe (column may be missing)
-- ---------------------------------------------------------------------------

do $$
declare
  has_is_published boolean;
  has_status boolean;
begin
  if not exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'beats'
  ) then
    return;
  end if;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'beats' and column_name = 'is_published'
  ) into has_is_published;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'beats' and column_name = 'status'
  ) into has_status;

  execute 'drop policy if exists "Anyone read published beats" on public.beats';

  if has_is_published then
    execute $pol$
      create policy "Anyone read published beats"
        on public.beats for select
        to anon, authenticated
        using (coalesce(is_published, true) = true)
    $pol$;
  elsif has_status then
    execute $pol$
      create policy "Anyone read published beats"
        on public.beats for select
        to anon, authenticated
        using (lower(coalesce(status, 'published')) in ('published', 'live', 'public'))
    $pol$;
  else
    -- No publish column on beats (storefront publish lives on uploads) — allow public SELECT.
    execute $pol$
      create policy "Anyone read published beats"
        on public.beats for select
        to anon, authenticated
        using (true)
    $pol$;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5) Video previews / ab_demos: public read featured/active only (schema-safe)
-- ---------------------------------------------------------------------------

do $$
declare
  vp_featured boolean;
  vp_visible boolean;
  ab_active boolean;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'video_previews'
  ) then
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'video_previews' and column_name = 'is_featured'
    ) into vp_featured;
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'video_previews' and column_name = 'is_visible'
    ) into vp_visible;

    execute 'drop policy if exists "Anyone read featured video previews" on public.video_previews';

    if vp_featured and vp_visible then
      execute $pol$
        create policy "Anyone read featured video previews"
          on public.video_previews for select
          to anon, authenticated
          using (coalesce(is_featured, false) = true or coalesce(is_visible, false) = true)
      $pol$;
    elsif vp_featured then
      execute $pol$
        create policy "Anyone read featured video previews"
          on public.video_previews for select
          to anon, authenticated
          using (coalesce(is_featured, false) = true)
      $pol$;
    elsif vp_visible then
      execute $pol$
        create policy "Anyone read featured video previews"
          on public.video_previews for select
          to anon, authenticated
          using (coalesce(is_visible, false) = true)
      $pol$;
    else
      execute $pol$
        create policy "Anyone read featured video previews"
          on public.video_previews for select
          to anon, authenticated
          using (true)
      $pol$;
    end if;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'ab_demos'
  ) then
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'ab_demos' and column_name = 'is_active'
    ) into ab_active;

    execute 'drop policy if exists "Anyone read active ab demos" on public.ab_demos';

    if ab_active then
      execute $pol$
        create policy "Anyone read active ab demos"
          on public.ab_demos for select
          to anon, authenticated
          using (coalesce(is_active, true) = true)
      $pol$;
    else
      execute $pol$
        create policy "Anyone read active ab demos"
          on public.ab_demos for select
          to anon, authenticated
          using (true)
      $pol$;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6) Releases / tracks: keep tier-gated SELECT (already in attestation migration)
--    Re-assert RLS enabled; no client write of r2 keys needed.
-- ---------------------------------------------------------------------------

-- (Policies "Published releases by tier" / "Tracks via readable releases" remain.)

-- ---------------------------------------------------------------------------
-- 7) Bookings / reactions: users insert/read own; no public read of private media keys
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'bookings') then
    execute 'drop policy if exists "Users insert own bookings" on public.bookings';
    execute $pol$
      create policy "Users insert own bookings"
        on public.bookings for insert
        to authenticated
        with check (user_id is null or user_id = auth.uid())
    $pol$;
    execute 'drop policy if exists "Users read own bookings" on public.bookings';
    execute $pol$
      create policy "Users read own bookings"
        on public.bookings for select
        to authenticated
        using (user_id = auth.uid())
    $pol$;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Done. Verify in Dashboard → Authentication → Policies.
-- Service role continues to bypass RLS for admin + Stripe webhook writers.
-- =============================================================================
