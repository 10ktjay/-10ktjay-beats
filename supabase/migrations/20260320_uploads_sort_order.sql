-- WEB-12: reorder support for Upload Center + ensure video_previews.sort_order is usable.
alter table if exists public.uploads
  add column if not exists sort_order integer not null default 0;

create index if not exists uploads_sort_order_idx on public.uploads (sort_order asc, created_at desc);

alter table if exists public.video_previews
  add column if not exists sort_order integer not null default 0;

create index if not exists video_previews_sort_order_idx
  on public.video_previews (is_featured, sort_order asc, created_at desc);

alter table if exists public.ab_demos
  add column if not exists sort_order integer not null default 0;

notify pgrst, 'reload schema';
