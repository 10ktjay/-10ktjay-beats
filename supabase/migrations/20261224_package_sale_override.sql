-- WEB-43: Optional per-package sale_price_override (null unset, 0 = free)

alter table if exists public.service_packages
  add column if not exists sale_price_override numeric(10,2);

comment on column public.service_packages.sale_price_override is
  'Optional absolute sale price (dollars). null = unset; 0 = free. Live on storefront + booking quote.';
