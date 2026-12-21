-- WEB-45 Owner-only RBAC (ASCII only). Idempotent. Safe to re-run.
-- roles: owner | admin | user
-- permissions: jsonb map of PermissionKey booleans (see lib/auth/permissions.ts)
-- Only owner (role=owner) may update role/permissions via authenticated client.
-- Service role (API after requireOwnerSession) bypasses RLS as usual.
-- After apply: NOTIFY pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 1) Schema
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists permissions jsonb default '{}'::jsonb,
  add column if not exists role text not null default 'user',
  add column if not exists is_banned boolean not null default false,
  add column if not exists banned_reason text;

comment on column public.profiles.permissions is
  'JSON map of PermissionKey booleans for OCC/Admin RBAC';
comment on column public.profiles.role is
  'Account role: owner | admin | user';

-- Normalize legacy / empty roles
update public.profiles
set role = 'user'
where role is null or btrim(role) = '';

-- Soft-check role values (drop + recreate so re-runs stay idempotent)
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (lower(role) in ('owner', 'admin', 'user'));

create index if not exists profiles_role_idx on public.profiles (lower(role));

-- ---------------------------------------------------------------------------
-- 2) Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role, '')) = 'owner'
  );
$$;

create or replace function public.has_perm(perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_owner()
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and lower(coalesce(p.role, '')) = 'admin'
        and coalesce((p.permissions ->> perm)::boolean, false) = true
    );
$$;

revoke all on function public.is_owner() from public;
revoke all on function public.has_perm(text) from public;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.has_perm(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Block non-owner client updates to privileged profile columns
--    Service role (auth.uid() is null) still bypasses.
--    Owner may update another user's role/permissions (team panel via user JWT
--    is uncommon — preferred path is service-role API). Owner self-updates allowed.
-- ---------------------------------------------------------------------------

create or replace function public.profiles_block_privileged_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_is_owner boolean := false;
begin
  if auth.uid() is null then
    return new;
  end if;

  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and lower(coalesce(p.role, '')) = 'owner'
  ) into actor_is_owner;

  if new.membership_tier is distinct from old.membership_tier
     or new.is_banned is distinct from old.is_banned
     or coalesce(new.banned_reason, '') is distinct from coalesce(old.banned_reason, '')
     or coalesce(new.stripe_customer_id, '') is distinct from coalesce(old.stripe_customer_id, '')
     or coalesce(new.stripe_subscription_id, '') is distinct from coalesce(old.stripe_subscription_id, '')
  then
    raise exception 'Privileged profile fields can only be updated by the server (service role).';
  end if;

  if new.role is distinct from old.role
     or coalesce(new.permissions::text, '') is distinct from coalesce(old.permissions::text, '')
  then
    if not actor_is_owner then
      raise exception 'Only the owner can update role or permissions.';
    end if;
    -- Never demote an owner via client path
    if lower(coalesce(old.role, '')) = 'owner' and lower(coalesce(new.role, '')) <> 'owner' then
      raise exception 'Cannot demote the owner role.';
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

-- ---------------------------------------------------------------------------
-- 4) RLS: profiles
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_owner());

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update
  to authenticated
  using (id = auth.uid() or public.is_owner())
  with check (id = auth.uid() or public.is_owner());

-- ---------------------------------------------------------------------------
-- 5) Permission-scoped admin read helpers (tables admins may need via JWT)
--    Most OCC/Admin writes stay on service-role API routes after requireAdminSession.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'uploads'
  ) then
    execute 'drop policy if exists "Admins read uploads by beats perm" on public.uploads';
    execute $p$
      create policy "Admins read uploads by beats perm"
        on public.uploads for select
        to authenticated
        using (
          public.has_perm('beats_view')
          or public.has_perm('beats_edit')
          or status = 'published'
        )
    $p$;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'orders'
  ) then
    execute 'drop policy if exists "Admins read orders by promos perm" on public.orders';
    execute $p$
      create policy "Admins read orders by promos perm"
        on public.orders for select
        to authenticated
        using (public.has_perm('promos_orders') or user_id = auth.uid())
    $p$;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'bookings'
  ) then
    execute 'drop policy if exists "Admins read bookings by promos perm" on public.bookings';
    execute $p$
      create policy "Admins read bookings by promos perm"
        on public.bookings for select
        to authenticated
        using (public.has_perm('promos_orders') or user_id = auth.uid())
    $p$;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'qa_questions'
  ) then
    execute 'drop policy if exists "Admins read qa by moderation perm" on public.qa_questions';
    execute $p$
      create policy "Admins read qa by moderation perm"
        on public.qa_questions for select
        to authenticated
        using (public.has_perm('moderation_users') or status = 'answered')
    $p$;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'anonymous_stories'
  ) then
    execute 'drop policy if exists "Admins read stories by moderation perm" on public.anonymous_stories';
    execute $p$
      create policy "Admins read stories by moderation perm"
        on public.anonymous_stories for select
        to authenticated
        using (public.has_perm('moderation_users') or status = 'approved')
    $p$;
  end if;

  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'reactions'
  ) then
    execute 'drop policy if exists "Admins read reactions by moderation perm" on public.reactions';
    execute $p$
      create policy "Admins read reactions by moderation perm"
        on public.reactions for select
        to authenticated
        using (public.has_perm('moderation_users') or user_id = auth.uid())
    $p$;
  end if;
end $$;

notify pgrst, 'reload schema';
