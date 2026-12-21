-- WEB-23: public.beats columns required by Upload Center upsert + owner PATCH.
-- Mirrors supabase/PASTE_BEATS_SORT_ORDER.sql

alter table if exists public.beats
  add column if not exists is_published boolean not null default false;

alter table if exists public.beats
  add column if not exists sort_order integer not null default 0;

alter table if exists public.beats
  add column if not exists is_featured boolean not null default false;

alter table if exists public.beats add column if not exists title text;
alter table if exists public.beats add column if not exists slug text;
alter table if exists public.beats add column if not exists genre text;
alter table if exists public.beats add column if not exists mood text;
alter table if exists public.beats add column if not exists bpm integer;
alter table if exists public.beats add column if not exists key text;
alter table if exists public.beats add column if not exists price_basic numeric;
alter table if exists public.beats add column if not exists price_premium numeric;
alter table if exists public.beats add column if not exists price_exclusive numeric;
alter table if exists public.beats add column if not exists cover_url text;
alter table if exists public.beats add column if not exists preview_url text;
alter table if exists public.beats add column if not exists created_at timestamptz not null default now();

create index if not exists beats_sort_order_idx
  on public.beats (sort_order asc, created_at desc);

create index if not exists beats_is_published_idx
  on public.beats (is_published);

do $$
begin
  if not exists (
    select 1
    from pg_index i
    join pg_class c on c.oid = i.indexrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where n.nspname = 'public'
      and i.indrelid = 'public.beats'::regclass
      and i.indisunique
      and a.attname = 'slug'
      and a.attnum > 0
      and not a.attisdropped
  ) then
    execute 'create unique index beats_slug_uidx on public.beats (slug)';
  end if;
exception
  when others then
    raise notice 'beats slug unique index skipped: %', sqlerrm;
end $$;

notify pgrst, 'reload schema';
