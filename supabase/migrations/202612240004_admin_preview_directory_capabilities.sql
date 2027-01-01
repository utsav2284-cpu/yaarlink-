-- Preview-only Admin & Roles directory capability contract.
-- No tables, rows, users, roles, sessions, or Production objects are changed.
-- The function remains SECURITY DEFINER with an empty search_path and re-checks
-- the caller's live admin/AAL2/current-session/TOTP/RBAC state on every call.

do $$ begin
  if to_regclass('preview.preview_creators') is null or to_regclass('preview.preview_campaigns') is null then
    raise exception 'preview_only_schema_required';
  end if;
  if to_regclass('public.creators') is not null or to_regclass('public.campaigns') is not null or to_regclass('public.applications') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
end $$;

create or replace function admin.admin_directory() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_profiles jsonb := '[]'::jsonb;
  v_roles jsonb := '[]'::jsonb;
  v_assignments jsonb := '[]'::jsonb;
  v_invitations jsonb := '[]'::jsonb;
  v_profiles_supported boolean;
  v_roles_supported boolean;
  v_assignments_supported boolean;
  v_invitations_supported boolean;
  v_role_writes_supported boolean;
begin
  -- Explicit flags distinguish an authorized empty section from a section
  -- that the caller's role is not allowed to read.
  v_profiles_supported := admin.has_permission('admins.read');
  v_roles_supported := admin.has_permission('roles.read');
  v_assignments_supported := v_roles_supported;
  v_invitations_supported := admin.has_permission('admins.invite');
  v_role_writes_supported := admin.has_permission('roles.manage');

  if not (v_profiles_supported or v_roles_supported) then
    raise exception 'not_authorized';
  end if;

  if v_profiles_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_profiles from (
      select auth_user_id, display_name, status, is_owner, created_at, last_login_at
      from admin.admin_profiles order by created_at desc
    ) q;
  end if;
  if v_roles_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.key), '[]'::jsonb) into v_roles from (
      select key, name, description, is_system from admin.admin_roles order by key
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.granted_at desc), '[]'::jsonb) into v_assignments from (
      select auth_user_id, role_key, granted_at, expires_at, is_current, revoked_at, revoke_reason
      from admin.admin_role_assignments order by granted_at desc
    ) q;
  end if;
  if v_invitations_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_invitations from (
      select id, email, status, intended_role_key, expires_at, accepted_at, created_at
      from admin.admin_invitations order by created_at desc
    ) q;
  end if;

  return jsonb_build_object(
    'profiles', v_profiles,
    'roles', v_roles,
    'assignments', v_assignments,
    'invitations', v_invitations,
    'profiles_supported', v_profiles_supported,
    'roles_supported', v_roles_supported,
    'assignments_supported', v_assignments_supported,
    'invitations_supported', v_invitations_supported,
    'role_writes_supported', v_role_writes_supported
  );
end $$;
revoke all on function admin.admin_directory() from public, anon, authenticated, service_role;
grant execute on function admin.admin_directory() to authenticated;

-- Security & MFA is read-only. This registry-only helper is not an Auth session
-- revocation API and must not be executable by browser/API roles.
revoke all on function admin.admin_revoke_session(uuid,text) from public, anon, authenticated, service_role;

-- The inspected Preview authenticator role already has
-- pgrst.db_schemas='public, graphql_public, admin, preview'. Do not reset or
-- broaden that setting here. Reload both configuration and schema cache; the
-- effective runtime schema list must be verified with authorized API probes.
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
