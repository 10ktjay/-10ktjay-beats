-- WEB-17 resume (ASCII only). Idempotent. Beats + video_previews + ab_demos + bookings.

do $$
declare
  has_is_published boolean := false;
  has_status boolean := false;
  vp_featured boolean := false;
  vp_visible boolean := false;
  ab_active boolean := false;
begin
  -- beats
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'beats'
  ) then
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
  end if;

  -- video_previews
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

    execute format('drop policy if exists %I on public.video_previews', 'Anyone read featured video previews');
    execute format('drop policy if exists %I on public.video_previews', 'Public can view video previews');
    execute format('drop policy if exists %I on public.video_previews', 'Anyone can read video_previews');
    execute format('drop policy if exists %I on public.video_previews', 'Enable read access for all users');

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

  -- ab_demos
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'ab_demos'
  ) then
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'ab_demos' and column_name = 'is_active'
    ) into ab_active;

    execute format('drop policy if exists %I on public.ab_demos', 'Anyone read active ab demos');
    execute format('drop policy if exists %I on public.ab_demos', 'Public can view ab demos');
    execute format('drop policy if exists %I on public.ab_demos', 'Anyone can read ab_demos');
    execute format('drop policy if exists %I on public.ab_demos', 'Enable read access for all users');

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

  -- bookings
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
