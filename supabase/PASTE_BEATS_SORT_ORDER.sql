-- WEB-23: Align public.beats with Upload Center upsert + owner PATCH (safe to re-run).
-- Paste in Supabase SQL Editor, then retry publishing a beat from Upload Center.
--
-- App writes (admin/uploads upsert on conflict slug):
--   title, slug, genre, mood, bpm, key,
--   price_basic, price_premium, price_exclusive,
--   cover_url, preview_url, is_published, sort_order
-- App PATCH (owner/beats/[id]) also may set: is_featured
--
-- is_published may already exist — IF NOT EXISTS keeps this idempotent.

alter table if exists public.beats
  add column if not exists is_published boolean not null default false;

alter table if exists public.beats
  add column if not exists sort_order integer not null default 0;

alter table if exists public.beats
  add column if not exists is_featured boolean not null default false;

-- Defensive: ensure every other upsert/select column exists (no-op when present)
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

-- Upsert uses onConflict: "slug" — ensure a unique index exists (skip if one already covers slug)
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
