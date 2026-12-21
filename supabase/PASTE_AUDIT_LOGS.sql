-- Append-only owner audit log. Idempotent. Safe to re-run.
-- Inserts: service role only. Reads: owner role only.
-- UPDATE and DELETE are rejected for every role, including service role.

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  actor_role text,
  action text not null,
  target_type text,
  target_id text,
  before_state jsonb,
  after_state jsonb,
  ip_address text,
  user_agent text
);

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_action_idx on public.audit_logs (action, created_at desc);
create index if not exists audit_logs_target_idx on public.audit_logs (target_type, target_id);

alter table public.audit_logs enable row level security;

drop policy if exists "Owners read audit logs" on public.audit_logs;
create policy "Owners read audit logs"
  on public.audit_logs for select
  to authenticated
  using (public.is_owner());

drop policy if exists "Anyone insert audit logs" on public.audit_logs;
drop policy if exists "Owners update audit logs" on public.audit_logs;
drop policy if exists "Owners delete audit logs" on public.audit_logs;

revoke insert, update, delete on table public.audit_logs from anon, authenticated;
revoke update, delete on table public.audit_logs from service_role;
grant select on table public.audit_logs to authenticated;

create or replace function public.audit_logs_append_only()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'audit_logs is append-only';
end;
$$;

drop trigger if exists audit_logs_no_update on public.audit_logs;
create trigger audit_logs_no_update
  before update on public.audit_logs
  for each row
  execute function public.audit_logs_append_only();

drop trigger if exists audit_logs_no_delete on public.audit_logs;
create trigger audit_logs_no_delete
  before delete on public.audit_logs
  for each row
  execute function public.audit_logs_append_only();

notify pgrst, 'reload schema';
