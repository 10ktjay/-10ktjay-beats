-- Master Sale lives in site_settings.settings JSON (no new tables).
-- Paste in Supabase SQL Editor after deploy if license/sale saves look empty.
-- Idempotent: safe to re-run.

create table if not exists public.site_settings (
  id text primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "site_settings_public_read" on public.site_settings;
create policy "site_settings_public_read"
  on public.site_settings
  for select
  to anon, authenticated
  using (true);

insert into public.site_settings (id, settings, updated_at)
values (
  'main',
  jsonb_build_object(
    'master_sale', jsonb_build_object(
      'enabled', false,
      'mode', 'percent',
      'percent_off', 20,
      'fixed_price', 19.99,
      'label', 'FLASH SALE',
      'expires_at', '',
      'selected', jsonb_build_object(
        'packages', '[]'::jsonb,
        'beats', '[]'::jsonb,
        'packs', '[]'::jsonb,
        'vault', '[]'::jsonb,
        'photos', '[]'::jsonb
      )
    )
  ),
  now()
)
on conflict (id) do update
set
  settings = coalesce(public.site_settings.settings, '{}'::jsonb)
    || case
      when public.site_settings.settings ? 'master_sale' then '{}'::jsonb
      else excluded.settings
    end,
  updated_at = now();

notify pgrst, 'reload schema';
