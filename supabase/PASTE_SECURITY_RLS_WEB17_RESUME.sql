-- =============================================================================
-- WEB-17 resume patch — paste if the full script failed on beats.is_published
-- Idempotent. Starts at section 4 (beats) through remaining sections.
-- Sections 0–3 (RLS enable, profiles trigger, orders, uploads) already applied.
-- =============================================================================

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
-- 5) Video previews / ab_demos: public read featured/active only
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
-- ---------------------------------------------------------------------------

-- (Policies "Published releases by tier" / "Tracks via readable releases" remain.)

-- ---------------------------------------------------------------------------
-- 7) Bookings: users insert/read own
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'bookings'
  ) then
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
-- =============================================================================
