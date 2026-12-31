-- Preview-only admin module mediation for yaarlink-admin-preview-v2.
-- No tables, seed rows, credentials, or Production objects are created/changed.
-- Every privileged function re-checks the caller's live admin/AAL2/session/RBAC state.

-- Fail closed if this file is accidentally pointed at a different database.
-- The dedicated Preview project has synthetic preview.* tables and no public
-- marketplace roots; Production has the public marketplace schema instead.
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
begin
  if not (admin.has_permission('admins.read') or admin.has_permission('roles.read')) then
    raise exception 'not_authorized';
  end if;
  if admin.has_permission('admins.read') then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_profiles from (
      select auth_user_id, display_name, status, is_owner, created_at, last_login_at
      from admin.admin_profiles order by created_at desc
    ) q;
  end if;
  if admin.has_permission('roles.read') then
    select coalesce(jsonb_agg(row_to_json(q) order by q.key), '[]'::jsonb) into v_roles from (
      select key, name, description, is_system from admin.admin_roles order by key
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.granted_at desc), '[]'::jsonb) into v_assignments from (
      select auth_user_id, role_key, granted_at, expires_at, is_current, revoked_at, revoke_reason
      from admin.admin_role_assignments order by granted_at desc
    ) q;
  end if;
  if admin.has_permission('admins.invite') then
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
    'invitations_supported', admin.has_permission('admins.invite'),
    'role_writes_supported', admin.has_permission('roles.manage')
  );
end $$;
revoke all on function admin.admin_directory() from public, anon, authenticated, service_role;
grant execute on function admin.admin_directory() to authenticated;

create or replace function admin.admin_security_overview() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_profile jsonb;
  v_mfa jsonb;
  v_sessions jsonb := '[]'::jsonb;
  v_events jsonb := '[]'::jsonb;
  v_alerts jsonb := '[]'::jsonb;
begin
  if not admin.has_permission('security.read') then raise exception 'not_authorized'; end if;
  select row_to_json(q) into v_profile from (
    select auth_user_id, display_name, status, is_owner, last_login_at, created_at
    from admin.admin_profiles where auth_user_id = auth.uid()
  ) q;
  select row_to_json(q) into v_mfa from (
    select totp_verified_factor_count, has_verified_totp, last_factor_verified_at, last_synced_at, enrollment_required
    from admin.admin_mfa_status where auth_user_id = auth.uid()
  ) q;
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
    'profile', v_profile, 'mfa', v_mfa, 'sessions', v_sessions,
    'events', v_events, 'alerts', v_alerts,
    'session_revocation_supported', admin.has_permission('security.manage')
  );
end $$;
revoke all on function admin.admin_security_overview() from public, anon, authenticated, service_role;
grant execute on function admin.admin_security_overview() to authenticated;

create or replace function admin.admin_audit_search(
  p_query text default '', p_action text default '', p_from timestamptz default null,
  p_to timestamptz default null, p_limit integer default 50, p_offset integer default 0
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_query text := coalesce(p_query, '');
  v_action text := coalesce(p_action, '');
  v_limit integer := coalesce(p_limit, 50);
  v_offset integer := coalesce(p_offset, 0);
  v_total integer;
  v_rows jsonb;
begin
  if not admin.has_permission('audit.read') then raise exception 'not_authorized'; end if;
  if char_length(v_query) > 120 or char_length(v_action) > 100 then raise exception 'invalid_search'; end if;
  if v_limit < 1 or v_limit > 100 or v_offset < 0 or v_offset > 100000 then raise exception 'invalid_pagination'; end if;
  if p_from is not null and p_to is not null and p_to < p_from then raise exception 'invalid_date_range'; end if;
  with filtered as (
    -- Return only the privacy-safe fields consumed by the admin API. In
    -- particular, never expose audit reasons, request IDs, or state payloads
    -- through this directly executable RPC.
    select id, occurred_at, actor_auth_user_id, action, resource_type, resource_id, outcome
    from audit.audit_log
    where (v_query = '' or action ilike '%' || v_query || '%' or resource_type ilike '%' || v_query || '%' or resource_id ilike '%' || v_query || '%')
      and (v_action = '' or action ilike '%' || v_action || '%')
      and (p_from is null or occurred_at >= p_from)
      and (p_to is null or occurred_at < p_to)
  ), page as (
    select * from filtered order by occurred_at desc limit v_limit offset v_offset
  )
  select (select count(*)::int from filtered),
    coalesce((select jsonb_agg(row_to_json(page) order by page.occurred_at desc) from page), '[]'::jsonb)
  into v_total, v_rows;
  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end $$;
revoke all on function admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer) from public, anon, authenticated, service_role;
grant execute on function admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer) to authenticated;

create or replace function admin.admin_set_role(
  p_user_id uuid, p_role_key text, p_action text, p_reason text default null
) returns void
language plpgsql security definer set search_path='' as $$
declare
  v_target_owner boolean;
  v_caller_owner boolean;
  v_owner_count integer;
  v_assignment uuid;
begin
  if not admin.has_permission('roles.manage') then raise exception 'not_authorized'; end if;
  if p_action is null or p_action not in ('grant', 'revoke') then raise exception 'invalid_action'; end if;
  if p_reason is not null and char_length(p_reason) > 1000 then raise exception 'reason_too_long'; end if;
  if not exists (select 1 from admin.admin_roles where key = p_role_key) then raise exception 'invalid_role'; end if;
  select is_owner into v_target_owner from admin.admin_profiles where auth_user_id = p_user_id;
  if not found then raise exception 'admin_not_found'; end if;
  select is_owner into v_caller_owner from admin.admin_profiles where auth_user_id = auth.uid();
  if p_role_key = 'super_admin' and not coalesce(v_caller_owner, false) then
    raise exception 'owner_required';
  end if;
  if p_action = 'revoke' and p_role_key = 'super_admin' and coalesce(v_target_owner, false) then
    select count(*)::int into v_owner_count
    from admin.admin_profiles p
    join admin.admin_role_assignments a on a.auth_user_id = p.auth_user_id
    where p.is_owner and p.status = 'active' and a.role_key = 'super_admin'
      and a.is_current and (a.expires_at is null or a.expires_at > now());
    if v_owner_count <= 1 then raise exception 'last_owner_required'; end if;
  end if;
  if p_action = 'grant' then
    if exists (select 1 from admin.admin_role_assignments where auth_user_id = p_user_id and role_key = p_role_key and is_current) then
      raise exception 'role_already_assigned';
    end if;
    insert into admin.admin_role_assignments(auth_user_id, role_key, granted_by, reason)
    values (p_user_id, p_role_key, auth.uid(), p_reason);
  else
    update admin.admin_role_assignments
    set is_current = false, revoked_at = now(), revoked_by = auth.uid(), revoke_reason = 'revoked', reason = p_reason
    where auth_user_id = p_user_id and role_key = p_role_key and is_current
    returning id into v_assignment;
    if not found then raise exception 'role_assignment_not_found'; end if;
  end if;
  perform audit.append_audit(auth.uid(), 'admin.role.' || p_action, 'admin_role_assignment', p_user_id::text || ':' || p_role_key, 'success',
    jsonb_build_object('role', p_role_key), null, p_reason, '{}'::jsonb);
end $$;
revoke all on function admin.admin_set_role(uuid,text,text,text) from public, anon, authenticated, service_role;
grant execute on function admin.admin_set_role(uuid,text,text,text) to authenticated;

create or replace function admin.admin_revoke_session(p_session_id uuid, p_reason text default null) returns void
language plpgsql security definer set search_path='' as $$
declare v_current uuid; v_updated uuid;
begin
  if not admin.has_permission('security.manage') then raise exception 'not_authorized'; end if;
  if p_reason is not null and char_length(p_reason) > 500 then raise exception 'reason_too_long'; end if;
  begin v_current := (auth.jwt()->>'session_id')::uuid; exception when invalid_text_representation then v_current := null; end;
  if v_current is not null and v_current = p_session_id then raise exception 'cannot_revoke_current_session'; end if;
  update admin.admin_session_registry
  set revoked_at = now(), revoked_by = auth.uid(), revoke_reason = 'revoked'
  where session_id = p_session_id and revoked_at is null
  returning session_id into v_updated;
  if not found then raise exception 'session_not_found_or_revoked'; end if;
  perform audit.append_audit(auth.uid(), 'security.session_revoked', 'admin_session', p_session_id::text, 'success',
    '{}'::jsonb, null, p_reason, '{}'::jsonb);
end $$;
revoke all on function admin.admin_revoke_session(uuid,text) from public, anon, authenticated, service_role;
grant execute on function admin.admin_revoke_session(uuid,text) to authenticated;

notify pgrst, 'reload schema';
