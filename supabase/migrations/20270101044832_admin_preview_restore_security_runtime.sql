-- Preview-only forward reconciliation for the admin security runtime.
--
-- The original repository sequence contained fail-closed stubs and omitted
-- historical SQL. The preceding migrations now restore those objects in order;
-- this forward migration asserts the resulting security contract and closes
-- ACL drift found in the hosted Preview catalog. It does not rewrite hosted
-- migration history, create business records, or alter PostgREST settings.
-- Never apply this file to Production (dqhxgwzjwzvpqiilteld).

do $$ begin
  if to_regclass('preview.preview_creators') is null
     or to_regclass('preview.preview_campaigns') is null then
    raise exception 'preview_only_schema_required';
  end if;
  if to_regclass('public.creators') is not null
     or to_regclass('public.campaigns') is not null
     or to_regclass('public.applications') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;

  -- A clean rebuild must fail loudly rather than leave an initial stub or a
  -- missing RPC in place. These are the objects used by the real Admin UI.
  if to_regprocedure('admin.has_permission(text)') is null
     or to_regprocedure('admin.register_my_session()') is null
     or to_regprocedure('admin.admin_directory()') is null
     or to_regprocedure('admin.admin_security_overview()') is null
     or to_regprocedure('admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer)') is null
     or to_regprocedure('admin.admin_set_role(uuid,text,text,text)') is null
     or to_regprocedure('admin.marketplace_review_queue(text)') is null
     or to_regprocedure('admin.marketplace_review_decision(text,uuid,text,text)') is null
     or to_regprocedure('audit.append_audit(uuid,text,text,text,text,jsonb,jsonb,text,jsonb)') is null then
    raise exception 'admin_preview_runtime_incomplete';
  end if;
end $$;

-- The general permission predicate is the mediated API entry point. Lower-level
-- assurance helpers remain unavailable to browser/API roles; the dedicated
-- recovery runtime retains only its explicitly reviewed grants.
revoke all on function admin.current_admin_id() from public, anon, authenticated, service_role;
revoke all on function admin.is_active_admin() from public, anon, authenticated, service_role;
revoke all on function admin.has_aal2() from public, anon, authenticated, service_role;
revoke all on function admin.session_is_current() from public, anon, authenticated, service_role;
revoke all on function admin.has_verified_totp_factor() from public, anon, authenticated, service_role;
revoke all on function admin.has_step_up(text,text) from public, anon, authenticated, service_role;
grant execute on function admin.is_active_admin(), admin.has_aal2(), admin.session_is_current(), admin.has_verified_totp_factor()
  to preview_recovery_runtime;

revoke all on function admin.has_permission(text) from public, anon, service_role;
grant execute on function admin.has_permission(text) to authenticated;
revoke all on function admin.register_my_session() from public, anon, service_role;
grant execute on function admin.register_my_session() to authenticated;

-- Security & MFA is read-only. These registry/recovery helpers are not browser
-- or API session-revocation/MFA-management interfaces.
revoke all on function admin.admin_revoke_session(uuid,text) from public, anon, authenticated, service_role;
revoke all on function admin.generate_my_recovery_codes() from public, anon, authenticated, service_role;

-- Keep only the mediated module RPCs executable by authenticated callers. Each
-- function repeats the relevant admin.has_permission check internally.
revoke all on function admin.admin_directory() from public, anon, service_role;
revoke all on function admin.admin_security_overview() from public, anon, service_role;
revoke all on function admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer) from public, anon, service_role;
revoke all on function admin.admin_set_role(uuid,text,text,text) from public, anon, service_role;
revoke all on function admin.marketplace_review_queue(text) from public, anon, service_role;
revoke all on function admin.marketplace_review_decision(text,uuid,text,text) from public, anon, service_role;
grant execute on function admin.admin_directory(), admin.admin_security_overview(),
  admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer),
  admin.admin_set_role(uuid,text,text,text), admin.marketplace_review_queue(text),
  admin.marketplace_review_decision(text,uuid,text,text) to authenticated;

-- Audit writes remain service-role-only. The encoding helper is internal.
revoke all on function audit.append_audit(uuid,text,text,text,text,jsonb,jsonb,text,jsonb)
  from public, anon, authenticated;
grant execute on function audit.append_audit(uuid,text,text,text,text,jsonb,jsonb,text,jsonb) to service_role;
revoke all on function audit._enc(bytea) from public, anon, authenticated, service_role;

-- RLS stays enabled on every security-sensitive table. Direct API table
-- privileges are removed; mediated security-definer RPCs remain the path to
-- directory, audit and security data. Recovery-runtime grants are untouched.
alter table admin.admin_mfa_status enable row level security;
alter table admin.admin_recovery_codes enable row level security;
alter table admin.admin_session_registry enable row level security;
alter table admin.admin_step_up_events enable row level security;
alter table admin.account_recovery_events enable row level security;
alter table audit.audit_log enable row level security;
alter table audit.audit_chain_head enable row level security;
alter table security.login_attempts enable row level security;
alter table security.security_events enable row level security;
alter table security.security_alerts enable row level security;

revoke all on admin.admin_mfa_status, admin.admin_recovery_codes,
  admin.admin_session_registry, admin.admin_step_up_events,
  admin.account_recovery_events, audit.audit_log, audit.audit_chain_head,
  security.login_attempts, security.security_events, security.security_alerts
  from public, anon, authenticated;

-- Close the broad ops grants left by the historical synthetic schema. These
-- tables are not substitutes for agency, settings, or application records.
revoke all on ops.ops_site_config, ops.ops_notifications, ops.ops_backup_records
  from public, anon, authenticated;
revoke all on preview.crm_contacts, preview.crm_interactions,
  preview.preview_brands, preview.preview_users,
  preview.preview_campaign_applications, preview.preview_reports,
  preview.moderation_actions, preview.analytics_daily_rollups,
  preview.creator_review_decisions, preview.campaign_review_decisions,
  preview.notifications, preview.privacy_requests
  from public, anon, authenticated;

-- The preview.* tables are synthetic development fixtures, not a fallback
-- marketplace. Remove both table-level and residual column-level API access;
-- the mediated marketplace RPC must use a real public schema or stay denied.
revoke all on preview.preview_creators, preview.preview_campaigns
  from public, anon, authenticated;

-- REVOKE ON TABLE does not reliably remove older column privileges. Close
-- those explicitly for every current preview/ops table without touching the
-- dedicated preview_recovery_runtime role.
do $$ declare
  target record;
  column_list text;
begin
  for target in
    select n.nspname as schema_name, c.relname as table_name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('preview', 'ops') and c.relkind = 'r'
  loop
    select string_agg(format('%I', a.attname), ', ' order by a.attnum)
      into column_list
      from pg_attribute a
      where a.attrelid = format('%I.%I', target.schema_name, target.table_name)::regclass
        and a.attnum > 0 and not a.attisdropped;
    if column_list is not null then
      execute format('revoke all (%s) on %I.%I from authenticated', column_list, target.schema_name, target.table_name);
    end if;
  end loop;
end $$;

-- These live-only sample/review entry points are not used by the real Admin
-- dashboard. Keep the objects for offline history, but make them postgres-only.
revoke all on function preview.review_creator(uuid,text,text) from public, anon, authenticated, service_role;
revoke all on function preview.review_campaign(uuid,text,text) from public, anon, authenticated, service_role;
do $$ begin
  if to_regprocedure('admin.preview_sample_marketplace_queue(text)') is not null then
    revoke all on function admin.preview_sample_marketplace_queue(text) from public, anon, authenticated, service_role;
  end if;
  if to_regprocedure('admin.guard_marketplace_review_target(text,uuid,text)') is not null then
    revoke all on function admin.guard_marketplace_review_target(text,uuid,text) from public, anon, authenticated, service_role;
  end if;
end $$;

grant usage on schema admin, preview to authenticated;

-- The authenticator role already has pgrst.db_schemas including admin and
-- preview. Do not rewrite global PostgREST configuration here. Reload both
-- configuration and schema cache so stale metadata cannot be mistaken for a
-- successful RPC result; the application health probe checks the RPC itself.
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
