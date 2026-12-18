-- Run in Supabase Dashboard → SQL Editor (requires project DB access).
-- Allows authenticated users to insert their own activity_history and orders rows.

create policy "Users insert own history" on public.activity_history
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users insert own orders" on public.orders
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
