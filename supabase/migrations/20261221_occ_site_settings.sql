-- WEB-24: Ensure OCC CMS tables exist (mirrors PASTE_OCC_SITE_SETTINGS.sql)

create table if not exists public.service_packages (
  id text primary key,
  category text not null check (category in ('mix', 'video', 'bundle')),
  name text not null,
  summary text not null default '',
  includes jsonb not null default '[]'::jsonb,
  price numeric(10,2) not null default 0,
  days integer not null default 1,
  days_max integer,
  rush numeric(10,2) not null default 0,
  is_popular boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table if exists public.service_packages add column if not exists summary text not null default '';
alter table if exists public.service_packages add column if not exists includes jsonb not null default '[]'::jsonb;
alter table if exists public.service_packages add column if not exists price numeric(10,2) not null default 0;
alter table if exists public.service_packages add column if not exists days integer not null default 1;
alter table if exists public.service_packages add column if not exists days_max integer;
alter table if exists public.service_packages add column if not exists rush numeric(10,2) not null default 0;
alter table if exists public.service_packages add column if not exists is_popular boolean not null default false;
alter table if exists public.service_packages add column if not exists is_active boolean not null default true;
alter table if exists public.service_packages add column if not exists sort_order integer not null default 0;
alter table if exists public.service_packages add column if not exists updated_at timestamptz not null default now();

create index if not exists service_packages_active_sort_idx
  on public.service_packages (is_active, sort_order, category);

alter table public.service_packages enable row level security;

drop policy if exists "Anyone can read active service packages" on public.service_packages;
create policy "Anyone can read active service packages"
  on public.service_packages for select
  to anon, authenticated
  using (is_active = true);

create table if not exists public.site_settings (
  id text primary key default 'main',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table if exists public.site_settings add column if not exists settings jsonb not null default '{}'::jsonb;
alter table if exists public.site_settings add column if not exists updated_at timestamptz not null default now();

alter table public.site_settings enable row level security;

drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings"
  on public.site_settings for select
  to anon, authenticated
  using (true);

insert into public.site_settings (id, settings)
values ('main', '{}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.site_sections (
  id text primary key,
  label text not null,
  is_visible boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table if exists public.site_sections add column if not exists label text not null default '';
alter table if exists public.site_sections add column if not exists is_visible boolean not null default true;
alter table if exists public.site_sections add column if not exists sort_order integer not null default 0;
alter table if exists public.site_sections add column if not exists updated_at timestamptz not null default now();

create index if not exists site_sections_sort_idx
  on public.site_sections (sort_order);

alter table public.site_sections enable row level security;

drop policy if exists "Anyone can read site sections" on public.site_sections;
create policy "Anyone can read site sections"
  on public.site_sections for select
  to anon, authenticated
  using (true);

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table if exists public.faqs add column if not exists question text;
alter table if exists public.faqs add column if not exists answer text;
alter table if exists public.faqs add column if not exists is_active boolean not null default true;
alter table if exists public.faqs add column if not exists sort_order integer not null default 0;
alter table if exists public.faqs add column if not exists updated_at timestamptz not null default now();

create index if not exists faqs_active_sort_idx
  on public.faqs (is_active, sort_order);

alter table public.faqs enable row level security;

drop policy if exists "Anyone can read active faqs" on public.faqs;
create policy "Anyone can read active faqs"
  on public.faqs for select
  to anon, authenticated
  using (is_active = true);

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null default '',
  percent_off numeric(5,2),
  amount_off numeric(10,2),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.promo_codes add column if not exists code text;
alter table if exists public.promo_codes add column if not exists label text not null default '';
alter table if exists public.promo_codes add column if not exists percent_off numeric(5,2);
alter table if exists public.promo_codes add column if not exists amount_off numeric(10,2);
alter table if exists public.promo_codes add column if not exists is_active boolean not null default true;
alter table if exists public.promo_codes add column if not exists created_at timestamptz not null default now();
alter table if exists public.promo_codes add column if not exists updated_at timestamptz not null default now();

create index if not exists promo_codes_active_idx
  on public.promo_codes (is_active, code);

alter table public.promo_codes enable row level security;

drop policy if exists "Anyone can read active promo codes" on public.promo_codes;
create policy "Anyone can read active promo codes"
  on public.promo_codes for select
  to anon, authenticated
  using (is_active = true);

notify pgrst, 'reload schema';
