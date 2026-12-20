-- Account profile UX fields (WEB-6): identity, socials, avatar, PRO/IPI.
-- Run in Supabase Dashboard → SQL Editor (or via supabase db push).

alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists artist_name text,
  add column if not exists bio text,
  add column if not exists location text,
  add column if not exists avatar_url text,
  add column if not exists social_instagram text,
  add column if not exists social_x text,
  add column if not exists creator_role text,
  add column if not exists pro_society text,
  add column if not exists ipi_cae text;

comment on column public.profiles.creator_role is 'Optional: artist | producer | both';
comment on column public.profiles.pro_society is 'Optional PRO: BMI, ASCAP, SESAC, GMR, SOCAN, Other';
comment on column public.profiles.ipi_cae is 'Optional IPI/CAE number for split sheets';
comment on column public.profiles.avatar_url is 'Public avatar image URL (R2 or CDN)';
