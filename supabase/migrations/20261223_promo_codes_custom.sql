-- WEB-41: Custom promo pricing controls on promo_codes
-- discount_type, custom_price, applies_to, expires_at, max_uses, uses_count

alter table if exists public.promo_codes
  add column if not exists discount_type text not null default 'percent';

alter table if exists public.promo_codes
  add column if not exists custom_price numeric(10,2);

alter table if exists public.promo_codes
  add column if not exists applies_to jsonb not null default '["all"]'::jsonb;

alter table if exists public.promo_codes
  add column if not exists expires_at timestamptz;

alter table if exists public.promo_codes
  add column if not exists max_uses integer;

alter table if exists public.promo_codes
  add column if not exists uses_count integer not null default 0;

update public.promo_codes
set discount_type = 'percent'
where discount_type is null or btrim(discount_type) = '';

update public.promo_codes
set applies_to = '["all"]'::jsonb
where applies_to is null or applies_to = 'null'::jsonb or applies_to = '[]'::jsonb;

update public.promo_codes
set uses_count = 0
where uses_count is null;

create index if not exists promo_codes_expires_idx
  on public.promo_codes (expires_at)
  where expires_at is not null;
