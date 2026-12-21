-- Paste into Supabase → SQL Editor → Run (idempotent).
-- WEB-73: Site-wide hide + soft-delete visibility for storefront media.
-- Paste twin: supabase/PASTE_MEDIA_VISIBILITY.sql
--
-- Hide: is_hidden=true / hidden_at set — removed from public surfaces, R2 kept.
-- Delete: deleted_at set (+ status='deleted' on uploads) — block reads, revoke R2 in app.

-- ---------------------------------------------------------------------------
-- uploads
-- ---------------------------------------------------------------------------

alter table if exists public.uploads
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.uploads
  add column if not exists hidden_at timestamptz;

alter table if exists public.uploads
  add column if not exists deleted_at timestamptz;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'uploads'
  ) then
    alter table public.uploads drop constraint if exists uploads_status_check;
    alter table public.uploads
      add constraint uploads_status_check
      check (status in ('draft', 'published', 'deleted'));
  end if;
exception
  when others then
    raise notice 'uploads_status_check skipped: %', sqlerrm;
end $$;

create index if not exists uploads_visibility_idx
  on public.uploads (status, is_hidden, deleted_at, kind, created_at desc);

drop policy if exists "Anyone read published uploads" on public.uploads;
create policy "Anyone read published uploads"
  on public.uploads for select
  to anon, authenticated
  using (
    status = 'published'
    and coalesce(is_hidden, false) = false
    and hidden_at is null
    and deleted_at is null
  );

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'uploads'
  ) then
    execute 'revoke select on table public.uploads from anon, authenticated';
    execute $g$
      grant select (
        id, uploader_id, kind, title, cover_url, preview_url, status, sort_order, created_at,
        is_hidden, hidden_at, deleted_at
      ) on table public.uploads to anon, authenticated
    $g$;
  end if;
exception
  when others then
    raise notice 'uploads column grants skipped: %', sqlerrm;
end $$;

comment on column public.uploads.is_hidden is 'OCC Hide — excluded from public catalog; R2 retained';
comment on column public.uploads.hidden_at is 'When set, treated as hidden (same as is_hidden=true)';
comment on column public.uploads.deleted_at is 'OCC soft-delete — block reads/downloads; R2 revoked by app';

-- ---------------------------------------------------------------------------
-- beats
-- ---------------------------------------------------------------------------

alter table if exists public.beats
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.beats
  add column if not exists hidden_at timestamptz;

alter table if exists public.beats
  add column if not exists deleted_at timestamptz;

create index if not exists beats_visibility_idx
  on public.beats (is_published, is_hidden, deleted_at, created_at desc);

do $$
begin
  if not exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'beats'
  ) then
    return;
  end if;

  execute 'drop policy if exists "Anyone read published beats" on public.beats';
  execute $p$
    create policy "Anyone read published beats"
      on public.beats for select
      to anon, authenticated
      using (
        coalesce(is_published, true) = true
        and coalesce(is_hidden, false) = false
        and hidden_at is null
        and deleted_at is null
      )
  $p$;
exception
  when others then
    raise notice 'beats visibility policy skipped: %', sqlerrm;
end $$;

comment on column public.beats.is_hidden is 'OCC Hide — excluded from public catalog; R2 retained';
comment on column public.beats.deleted_at is 'OCC soft-delete — block reads/downloads';

-- ---------------------------------------------------------------------------
-- releases (vault)
-- ---------------------------------------------------------------------------

alter table if exists public.releases
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.releases
  add column if not exists hidden_at timestamptz;

alter table if exists public.releases
  add column if not exists deleted_at timestamptz;

create index if not exists releases_visibility_idx
  on public.releases (is_published, is_hidden, deleted_at, created_at desc);

drop policy if exists "Published releases by tier" on public.releases;
create policy "Published releases by tier"
  on public.releases
  for select
  to anon, authenticated
  using (
    is_published = true
    and coalesce(is_hidden, false) = false
    and hidden_at is null
    and deleted_at is null
    and public.tier_rank(public.current_membership_tier()) >= public.tier_rank(min_tier)
  );

-- ---------------------------------------------------------------------------
-- tracks (soft-delete only; visibility inherits parent release)
-- ---------------------------------------------------------------------------

alter table if exists public.tracks
  add column if not exists deleted_at timestamptz;

-- ---------------------------------------------------------------------------
-- video_previews (clips / featured)
-- ---------------------------------------------------------------------------

alter table if exists public.video_previews
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.video_previews
  add column if not exists hidden_at timestamptz;

alter table if exists public.video_previews
  add column if not exists deleted_at timestamptz;

create index if not exists video_previews_visibility_idx
  on public.video_previews (is_featured, is_hidden, deleted_at, sort_order);

drop policy if exists "Anyone can read featured video previews" on public.video_previews;
create policy "Anyone can read featured video previews"
  on public.video_previews for select
  to anon, authenticated
  using (
    is_featured = true
    and coalesce(is_hidden, false) = false
    and hidden_at is null
    and deleted_at is null
  );

-- ---------------------------------------------------------------------------
-- ab_demos
-- ---------------------------------------------------------------------------

alter table if exists public.ab_demos
  add column if not exists is_hidden boolean not null default false;

alter table if exists public.ab_demos
  add column if not exists hidden_at timestamptz;

alter table if exists public.ab_demos
  add column if not exists deleted_at timestamptz;

create index if not exists ab_demos_visibility_idx
  on public.ab_demos (is_active, is_hidden, deleted_at, created_at desc);

drop policy if exists "Anyone can read active ab demos" on public.ab_demos;
create policy "Anyone can read active ab demos"
  on public.ab_demos for select
  to anon, authenticated
  using (
    is_active = true
    and coalesce(is_hidden, false) = false
    and hidden_at is null
    and deleted_at is null
  );

notify pgrst, 'reload schema';
