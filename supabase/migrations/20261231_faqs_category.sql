-- FAQ categories for OCC Homepage FAQ tab + storefront grouping.
-- Idempotent. Paste twin: supabase/PASTE_FAQS_CATEGORY.sql

alter table if exists public.faqs
  add column if not exists category text not null default 'beats-licensing';

alter table if exists public.faqs
  drop constraint if exists faqs_category_check;

alter table if exists public.faqs
  add constraint faqs_category_check
  check (
    category in (
      'beats-licensing',
      'mixing-bookings',
      'reactions-community',
      'payments-support'
    )
  );

create index if not exists faqs_category_sort_idx
  on public.faqs (category, is_active, sort_order);

comment on column public.faqs.category is
  'FAQ group: beats-licensing | mixing-bookings | reactions-community | payments-support';
