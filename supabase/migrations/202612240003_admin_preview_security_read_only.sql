-- Preview-only Security & MFA read contract. No rows, users, factors, roles,
-- or sessions are created or changed by this migration.
-- Fail closed if this file is accidentally pointed at Production.
do $$ begin
  if to_regclass('preview.preview_creators') is null or to_regclass('preview.preview_campaigns') is null then
    raise exception 'preview_only_schema_required';
  end if;
  if to_regclass('public.creators') is not null or to_regclass('public.campaigns') is not null or to_regclass('public.applications') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
end $$;

create or replace function admin.admin_security_overview() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_profile jsonb;
  v_synced_mfa jsonb;
  v_mfa jsonb;
  v_authentication jsonb;
  v_sessions jsonb := '[]'::jsonb;
  v_events jsonb := '[]'::jsonb;
  v_alerts jsonb := '[]'::jsonb;
  v_totp_factors integer;
  v_verified_totp_factors integer;
  v_last_factor_updated_at timestamptz;
begin
  -- This predicate checks active admin, AAL2, current registered session,
  -- verified TOTP, and the caller's live role before any row is returned.
  if not admin.has_permission('security.read') then raise exception 'not_authorized'; end if;

  select row_to_json(q) into v_profile from (
    select auth_user_id, display_name, status, is_owner, last_login_at, created_at
    from admin.admin_profiles where auth_user_id = auth.uid()
  ) q;
  select row_to_json(q) into v_synced_mfa from (
    select last_factor_verified_at, last_synced_at
    from admin.admin_mfa_status where auth_user_id = auth.uid()
  ) q;

  -- auth.mfa_factors contains secrets and phone/WebAuthn fields. Never use
  -- row_to_json on it: return only aggregate, non-secret assurance metadata.
  select
    count(*) filter (where f.factor_type = 'totp')::int,
    count(*) filter (where f.factor_type = 'totp' and f.status = 'verified')::int,
    max(f.updated_at) filter (where f.factor_type = 'totp' and f.status = 'verified')
  into v_totp_factors, v_verified_totp_factors, v_last_factor_updated_at
  from auth.mfa_factors f where f.user_id = auth.uid();

  v_mfa := jsonb_build_object(
    'has_verified_totp', v_verified_totp_factors > 0,
    'totp_factor_count', coalesce(v_totp_factors, 0),
    'totp_verified_factor_count', coalesce(v_verified_totp_factors, 0),
    'last_factor_verified_at', v_synced_mfa->>'last_factor_verified_at',
    'last_factor_updated_at', v_last_factor_updated_at,
    'last_synced_at', v_synced_mfa->>'last_synced_at',
    'enrollment_required', coalesce(v_verified_totp_factors, 0) = 0
  );
  v_authentication := jsonb_build_object(
    'aal', coalesce(auth.jwt()->>'aal', 'aal1'),
    'session_registered', admin.session_is_current(),
    'active_admin', admin.is_active_admin(),
    'verified_totp', v_verified_totp_factors > 0
  );

  if admin.has_permission('security.manage') then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_sessions from (
      select session_id, auth_user_id, aal_at_issue, created_at, last_seen_at, revoked_at, revoke_reason
      from admin.admin_session_registry order by created_at desc limit 200
    ) q;
  else
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_sessions from (
      select session_id, auth_user_id, aal_at_issue, created_at, last_seen_at, revoked_at, revoke_reason
      from admin.admin_session_registry where auth_user_id = auth.uid() order by created_at desc limit 50
    ) q;
  end if;
  select coalesce(jsonb_agg(row_to_json(q) order by q.occurred_at desc), '[]'::jsonb) into v_events from (
    select id, occurred_at, event_type, severity, auth_user_id, actor_auth_user_id
    from security.security_events order by occurred_at desc limit 100
  ) q;
  select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_alerts from (
    select id, title, severity, status, assigned_to, created_at, resolved_at
    from security.security_alerts order by created_at desc limit 100
  ) q;

  return jsonb_build_object(
    'profile', v_profile,
    'mfa', v_mfa,
    'authentication', v_authentication,
    'sessions', v_sessions,
    'events', v_events,
    'alerts', v_alerts,
    'read_only', true,
    'session_revocation_supported', false
  );
end $$;
revoke all on function admin.admin_security_overview() from public, anon, authenticated, service_role;
grant execute on function admin.admin_security_overview() to authenticated;

-- The registry-only revocation helper is not an Auth session revocation and
-- must not be callable by a browser/API role. Security & MFA is read-only.
revoke all on function admin.admin_revoke_session(uuid,text) from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
