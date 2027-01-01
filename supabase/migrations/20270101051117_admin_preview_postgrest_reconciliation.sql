-- Preview-only forward reconciliation for PostgREST exposure and API least privilege.
-- Never apply this file to Production (dqhxgwzjwzvpqiilteld).
-- The preceding migrations create the real admin RPCs. This migration does not
-- create users, business records, credentials, or a marketplace fallback.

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

  if to_regprocedure('admin.has_permission(text)') is null
     or to_regprocedure('admin.register_my_session()') is null
     or to_regprocedure('admin.admin_directory()') is null
     or to_regprocedure('admin.admin_security_overview()') is null
     or to_regprocedure('admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer)') is null
     or to_regprocedure('admin.admin_set_role(uuid,text,text,text)') is null
     or to_regprocedure('admin.marketplace_review_queue(text)') is null
     or to_regprocedure('admin.marketplace_review_decision(text,uuid,text,text)') is null then
    raise exception 'admin_preview_runtime_incomplete';
  end if;
end $$;

-- Only the mediated admin RPCs and the standard public/bootstrap schemas are
-- API entry points. In particular, do not expose the synthetic preview schema
-- or the internal audit/security/ops schemas to PostgREST clients.
alter role authenticator set pgrst.db_schemas='public, graphql_public, admin';
revoke usage on schema audit, security, ops, preview from public, anon, authenticated;
grant usage on schema admin to authenticated;

-- Table-level REVOKE does not remove old column privileges. Close both layers
-- for every current internal table/view, without changing the dedicated
-- preview_recovery_runtime role.
revoke all privileges on all tables in schema admin, audit, security, ops, preview
  from public, anon, authenticated;
revoke all privileges on all sequences in schema admin, audit, security, ops, preview
  from public, anon, authenticated;

do $$ declare
  target record;
  column_list text;
begin
  for target in
    select n.nspname as schema_name, c.relname as table_name
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('admin', 'audit', 'security', 'ops', 'preview')
      and c.relkind in ('r', 'v', 'm')
  loop
    select string_agg(format('%I', a.attname), ', ' order by a.attnum)
      into column_list
      from pg_attribute a
      where a.attrelid = format('%I.%I', target.schema_name, target.table_name)::regclass
        and a.attnum > 0 and not a.attisdropped;
    if column_list is not null then
      execute format(
        'revoke all (%s) on %I.%I from public, anon, authenticated',
        column_list, target.schema_name, target.table_name
      );
    end if;
  end loop;
end $$;

-- Start from no API execution on internal routines, then re-grant only the
-- reviewed entry points used by the admin UI and invited-owner setup.
revoke all privileges on all functions in schema admin, audit, security, ops, preview
  from public, anon, authenticated;

revoke all on function admin.admin_revoke_session(uuid,text)
  from public, anon, authenticated, service_role;
revoke all on function admin.generate_my_recovery_codes()
  from public, anon, authenticated, service_role;
revoke all on function preview.review_creator(uuid,text,text)
  from public, anon, authenticated, service_role;
revoke all on function preview.review_campaign(uuid,text,text)
  from public, anon, authenticated, service_role;

-- The extra hosted sample migration is not needed by the real review RPCs.
-- Do not drop or rewrite hosted objects without provenance review: the blanket
-- REVOKE above makes both sample helpers non-executable to API roles. They are
-- never a marketplace fallback and the synthetic preview schema is not exposed.

grant execute on function admin.has_permission(text) to authenticated;
grant execute on function admin.register_my_session() to authenticated;
grant execute on function admin.admin_directory() to authenticated;
grant execute on function admin.admin_security_overview() to authenticated;
grant execute on function admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer) to authenticated;
grant execute on function admin.admin_set_role(uuid,text,text,text) to authenticated;
grant execute on function admin.marketplace_review_queue(text) to authenticated;
grant execute on function admin.marketplace_review_decision(text,uuid,text,text) to authenticated;
grant execute on function admin.validate_first_owner_invitation(text) to authenticated;
grant execute on function admin.claim_invited_first_owner(text,text) to authenticated;

-- Audit writes stay service-role-only; browser/API roles never receive them.
revoke all on function audit.append_audit(uuid,text,text,text,text,jsonb,jsonb,text,jsonb)
  from public, anon, authenticated;
grant execute on function audit.append_audit(uuid,text,text,text,text,jsonb,jsonb,text,jsonb)
  to service_role;

notify pgrst, 'reload config';
notify pgrst, 'reload schema';
