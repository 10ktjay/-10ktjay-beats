-- Swap Master Owner to toryg54@gmail.com; demote mrtory100@gmail.com to listener.
-- Idempotent — safe to re-run in Supabase SQL Editor.

update public.profiles
set
  role = 'owner',
  membership_tier = 'vip',
  permissions = '{
    "manage_beats": true,
    "manage_vault": true,
    "view_orders": true,
    "manage_bookings": true,
    "manage_reactions": true,
    "manage_promo_codes": true,
    "manage_team": true,
    "manage_users": true,
    "manage_memberships": true,
    "manage_uploads": true,
    "live_react_studio": true,
    "manage_qa": true,
    "manage_stories": true,
    "send_emails": true
  }'::jsonb
where lower(email) = 'toryg54@gmail.com';

update public.profiles
set
  role = 'listener',
  permissions = '{}'::jsonb
where lower(email) = 'mrtory100@gmail.com';
