-- WEB-17 / WEB-18 security RLS (ASCII only). Idempotent. Safe to re-run.
-- Expected final state after cleanup:
--   DROP: Users insert own orders, Authenticated insert/update/delete/read own uploads,
--         Public can view beats, duplicate video_previews/ab_demos read policies
--   KEEP/CREATE: Anyone read published uploads (status=published)
--   CREATE: schema-safe Anyone read published beats; featured video_previews; active ab_demos
--   CREATE: profiles privileged-column trigger; Users read/update own profile; Users read own orders
--   Admin Upload Center / Media Previews: service-role after requireAdminSession / requireMasterOwnerSession
-- After apply: NOTIFY pgrst, 'reload schema';

-- 0) Enable RLS
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles','orders','activity_history','bookings','reactions','qa_questions',
    'anonymous_stories','uploads','beats','releases','tracks','video_previews',
    'ab_demos','site_settings','site_sections','faqs','service_packages','promos',
    'subscribers','contact_messages'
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

-- 1) Profiles: block privileged client updates
create or replace function public.profiles_block_privileged_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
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

-- 2) Orders: no client INSERT (Stripe webhook / service role only)
drop policy if exists "Users insert own orders" on public.orders;
drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders"
  on public.orders for select
  to authenticated
  using (user_id = auth.uid());

-- 3) Uploads: drop permissive policies; published SELECT only
drop policy if exists "Authenticated insert uploads" on public.uploads;
drop policy if exists "Authenticated update uploads" on public.uploads;
drop policy if exists "Authenticated delete uploads" on public.uploads;
drop policy if exists "Authenticated read own uploads" on public.uploads;
drop policy if exists "Anyone read published uploads" on public.uploads;
create policy "Anyone read published uploads"
  on public.uploads for select
  to anon, authenticated
  using (status = 'published');

-- 4) Beats: drop legacy permissive name; schema-safe published SELECT
do $$
declare
  has_is_published boolean := false;
  has_status boolean := false;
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

  execute format('drop policy if exists %I on public.beats', 'Anyone read published beats');
  execute format('drop policy if exists %I on public.beats', 'Public can view beats');

  if has_is_published then
    execute format(
      'create policy %I on public.beats for select to anon, authenticated using (coalesce(is_published, true) = true)',
      'Anyone read published beats'
    );
  elsif has_status then
    execute format(
      'create policy %I on public.beats for select to anon, authenticated using (lower(coalesce(status, %L)) in (%L, %L, %L))',
      'Anyone read published beats',
      'published',
      'published',
      'live',
      'public'
    );
  else
    execute format(
      'create policy %I on public.beats for select to anon, authenticated using (true)',
      'Anyone read published beats'
    );
  end if;
end $$;

-- 5) video_previews / ab_demos: drop duplicates; schema-safe public SELECT
do $$
declare
  vp_featured boolean := false;
  vp_visible boolean := false;
  ab_active boolean := false;
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'video_previews'
  ) then
    -- Drop known duplicates / legacy names (idempotent)
    execute format('drop policy if exists %I on public.video_previews', 'Anyone read featured video previews');
    execute format('drop policy if exists %I on public.video_previews', 'Public can view video previews');
    execute format('drop policy if exists %I on public.video_previews', 'Anyone can read video_previews');
    execute format('drop policy if exists %I on public.video_previews', 'Enable read access for all users');

    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'video_previews' and column_name = 'is_featured'
    ) into vp_featured;
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'video_previews' and column_name = 'is_visible'
    ) into vp_visible;

    if vp_featured and vp_visible then
      execute format(
        'create policy %I on public.video_previews for select to anon, authenticated using (coalesce(is_featured, false) = true or coalesce(is_visible, false) = true)',
        'Anyone read featured video previews'
      );
    elsif vp_featured then
      execute format(
        'create policy %I on public.video_previews for select to anon, authenticated using (coalesce(is_featured, false) = true)',
        'Anyone read featured video previews'
      );
    elsif vp_visible then
      execute format(
        'create policy %I on public.video_previews for select to anon, authenticated using (coalesce(is_visible, false) = true)',
        'Anyone read featured video previews'
      );
    else
      execute format(
        'create policy %I on public.video_previews for select to anon, authenticated using (true)',
        'Anyone read featured video previews'
      );
    end if;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'ab_demos'
  ) then
    execute format('drop policy if exists %I on public.ab_demos', 'Anyone read active ab demos');
    execute format('drop policy if exists %I on public.ab_demos', 'Public can view ab demos');
    execute format('drop policy if exists %I on public.ab_demos', 'Anyone can read ab_demos');
    execute format('drop policy if exists %I on public.ab_demos', 'Enable read access for all users');

    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'ab_demos' and column_name = 'is_active'
    ) into ab_active;

    if ab_active then
      execute format(
        'create policy %I on public.ab_demos for select to anon, authenticated using (coalesce(is_active, true) = true)',
        'Anyone read active ab demos'
      );
    else
      execute format(
        'create policy %I on public.ab_demos for select to anon, authenticated using (true)',
        'Anyone read active ab demos'
      );
    end if;
  end if;
end $$;

-- 6) Releases/tracks: keep existing tier-gated SELECT policies from attestation migration.

-- 7) Bookings: own insert/read
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'bookings'
  ) then
    execute format('drop policy if exists %I on public.bookings', 'Users insert own bookings');
    execute format(
      'create policy %I on public.bookings for insert to authenticated with check (user_id is null or user_id = auth.uid())',
      'Users insert own bookings'
    );
    execute format('drop policy if exists %I on public.bookings', 'Users read own bookings');
    execute format(
      'create policy %I on public.bookings for select to authenticated using (user_id = auth.uid())',
      'Users read own bookings'
    );
  end if;
end $$;

NOTIFY pgrst, 'reload schema';

-- Spot-check in Dashboard -> Authentication -> Policies:
-- uploads: ONLY "Anyone read published uploads" (SELECT); no insert/update/delete for anon/authenticated
-- orders: ONLY "Users read own orders"; NO "Users insert own orders"
-- beats: "Anyone read published beats" present; "Public can view beats" absent
-- video_previews / ab_demos: single featured/active read policy; no duplicate public reads
-- profiles: trigger profiles_block_privileged_updates exists
