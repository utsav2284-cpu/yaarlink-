insert into public.settings (key, value) values ('admin_session_version', '0'), ('admin_totp_last_counter', '-1') on conflict (key) do nothing;

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  action text not null check (char_length(action) between 1 and 100),
  outcome text not null default 'success' check (outcome in ('success', 'failure')),
  entity text check (entity is null or char_length(entity) <= 60),
  entity_id uuid,
  details text check (details is null or char_length(details) <= 1000),
  ip_address text check (ip_address is null or char_length(ip_address) <= 120),
  created_at timestamp not null default now()
);

create index if not exists admin_audit_logs_created_at_idx on public.admin_audit_logs (created_at desc);
create index if not exists admin_audit_logs_action_created_at_idx on public.admin_audit_logs (action, created_at desc);
create index if not exists admin_audit_logs_entity_idx on public.admin_audit_logs (entity, entity_id, created_at desc);

alter table public.admin_audit_logs enable row level security;
revoke all on table public.admin_audit_logs from public, anon, authenticated;
revoke all on table public.admin_audit_logs from yaarlink_app;
grant select, insert on table public.admin_audit_logs to yaarlink_app;

drop policy if exists yaarlink_app_admin_audit_select on public.admin_audit_logs;
create policy yaarlink_app_admin_audit_select on public.admin_audit_logs for select to yaarlink_app using (true);
drop policy if exists yaarlink_app_admin_audit_insert on public.admin_audit_logs;
create policy yaarlink_app_admin_audit_insert on public.admin_audit_logs for insert to yaarlink_app with check (true);
