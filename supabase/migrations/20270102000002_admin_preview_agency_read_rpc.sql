-- Preview-only mediated Agency Management reads.
-- No agency table is exposed to PostgREST. These functions repeat live RBAC,
-- AAL2/MFA and tenant-membership checks on every call.

do $$ begin
  if to_regclass('agencies.agencies') is null or to_regclass('agencies.agency_members') is null then
    raise exception 'agency_schema_not_connected';
  end if;
  if to_regclass('app_preview.brands') is null or to_regclass('app_preview.creators') is null or to_regclass('app_preview.campaigns') is null then
    raise exception 'preview_only_application_schema_required';
  end if;
  if to_regclass('public.brands') is not null or to_regclass('public.creators') is not null or to_regclass('public.campaigns') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
end $$;

create or replace function admin.agency_directory(p_filters jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_query text;
  v_status text;
  v_verification text;
  v_sort text;
  v_from timestamptz;
  v_to timestamptz;
  v_limit integer;
  v_offset integer;
  v_limit_text text;
  v_offset_text text;
  v_total integer;
  v_rows jsonb;
  v_metrics jsonb;
  v_capabilities jsonb;
begin
  if p_filters is null then p_filters := '{}'::jsonb; end if;
  if jsonb_typeof(p_filters) <> 'object' then raise exception 'invalid_agency_filters'; end if;
  if not agencies.has_secure_session() then raise exception 'not_authorized'; end if;
  if not admin.has_permission('agencies.read')
     and not exists (select 1 from agencies.agency_members where user_id = auth.uid() and membership_status = 'active') then
    raise exception 'not_authorized';
  end if;

  v_query := agencies.payload_text(p_filters, 'q', 120, false);
  v_status := coalesce(agencies.payload_text(p_filters, 'status', 30, false), '');
  v_verification := coalesce(agencies.payload_text(p_filters, 'verification', 30, false), '');
  v_sort := coalesce(agencies.payload_text(p_filters, 'sort', 40, false), 'created_desc');
  if v_status <> '' and v_status not in ('active','suspended','deleted') then raise exception 'invalid_agency_status'; end if;
  if v_verification <> '' and v_verification not in ('pending','under_review','verified','rejected','suspended') then raise exception 'invalid_agency_verification_status'; end if;
  if v_sort not in ('created_desc','created_asc','name_asc','name_desc','verification_asc') then raise exception 'invalid_agency_sort'; end if;

  v_limit_text := coalesce(nullif(p_filters->>'limit',''), '20');
  v_offset_text := coalesce(nullif(p_filters->>'offset',''), '0');
  if v_limit_text !~ '^[0-9]{1,5}$' or v_offset_text !~ '^[0-9]{1,6}$' then raise exception 'invalid_agency_pagination'; end if;
  v_limit := v_limit_text::integer;
  v_offset := v_offset_text::integer;
  if v_limit < 1 or v_limit > 50 or v_offset > 100000 then raise exception 'invalid_agency_pagination'; end if;

  begin
    if nullif(p_filters->>'from','') is not null then v_from := (p_filters->>'from')::timestamptz; end if;
    if nullif(p_filters->>'to','') is not null then v_to := (p_filters->>'to')::timestamptz; end if;
  exception when invalid_text_representation or datetime_field_overflow then
    raise exception 'invalid_agency_date_range';
  end;
  if v_from is not null and v_to is not null and v_to < v_from then raise exception 'invalid_agency_date_range'; end if;

  -- Explicit projection: tax_identifier_hash, internal notes, settings and
  -- every other private column are absent before JSON is constructed.
  with filtered as (
    select
      a.id,a.agency_name,a.legal_name,a.slug,a.description,a.website,a.business_email,
      a.business_phone,a.country,a.state,a.city,a.business_type,a.registration_number,
      a.verification_status,a.account_status,a.onboarding_status,a.created_at,a.updated_at,
      a.verified_at,a.suspended_at,a.suspension_reason,
      (select count(*)::int from agencies.agency_members m where m.agency_id=a.id and m.membership_status='active') as member_count,
      (select count(*)::int from agencies.agency_brand_relationships r where r.agency_id=a.id and r.status in ('pending','active','paused')) as brand_count,
      (select count(*)::int from agencies.agency_creator_relationships r where r.agency_id=a.id and r.status in ('requested','pending','approved','active')) as creator_count,
      (select count(*)::int from agencies.agency_campaign_relationships r where r.agency_id=a.id and r.status in ('assigned','active','paused')) as campaign_count
    from agencies.agencies a
    where agencies.can_read_agency(a.id)
      and (
      (v_status = 'deleted' and a.account_status = 'deleted')
      or (v_status <> 'deleted' and a.account_status <> 'deleted'
          and (v_status = '' or a.account_status = v_status))
    )
      and (v_verification = '' or a.verification_status = v_verification)
      and (v_from is null or a.created_at >= v_from)
      and (v_to is null or a.created_at < v_to)
      and (v_query is null or v_query = ''
        or a.agency_name ilike '%'||v_query||'%'
        or a.legal_name ilike '%'||v_query||'%'
        or a.slug ilike '%'||v_query||'%'
        or a.business_email ilike '%'||v_query||'%'
        or a.country ilike '%'||v_query||'%'
        or a.city ilike '%'||v_query||'%')
  ), counted as (select count(*)::int as total from filtered), page as (
    select * from filtered
    order by
      case when v_sort = 'created_desc' then created_at end desc,
      case when v_sort = 'created_asc' then created_at end asc,
      case when v_sort = 'name_asc' then lower(agency_name) end asc,
      case when v_sort = 'name_desc' then lower(agency_name) end desc,
      case when v_sort = 'verification_asc' then verification_status end asc,
      id
    limit v_limit offset v_offset
  )
  select (select total from counted), coalesce((select jsonb_agg(row_to_json(page)) from page), '[]'::jsonb)
  into v_total, v_rows;

  select jsonb_build_object(
    'total_agencies',(select count(*)::int from agencies.agencies a where a.account_status <> 'deleted' and agencies.can_read_agency(a.id)),
    'active_agencies',(select count(*)::int from agencies.agencies a where a.account_status = 'active' and agencies.can_read_agency(a.id)),
    'pending_verification',(select count(*)::int from agencies.agencies a where a.account_status <> 'deleted' and a.verification_status = 'pending' and agencies.can_read_agency(a.id)),
    'verified_agencies',(select count(*)::int from agencies.agencies a where a.account_status <> 'deleted' and a.verification_status = 'verified' and agencies.can_read_agency(a.id)),
    'suspended_agencies',(select count(*)::int from agencies.agencies a where a.account_status = 'suspended' and agencies.can_read_agency(a.id)),
    'total_members',(select count(*)::int from agencies.agency_members m join agencies.agencies a on a.id=m.agency_id where m.membership_status='active' and a.account_status<>'deleted' and agencies.can_read_agency(a.id)),
    'managed_brands',(select count(*)::int from agencies.agency_brand_relationships r join agencies.agencies a on a.id=r.agency_id where r.status in ('pending','active','paused') and a.account_status<>'deleted' and agencies.can_read_agency(a.id)),
    'managed_creators',(select count(*)::int from agencies.agency_creator_relationships r join agencies.agencies a on a.id=r.agency_id where r.status in ('requested','pending','approved','active') and a.account_status<>'deleted' and agencies.can_read_agency(a.id)),
    'active_campaigns',(select count(*)::int from agencies.agency_campaign_relationships r join agencies.agencies a on a.id=r.agency_id where r.status in ('assigned','active','paused') and a.account_status<>'deleted' and agencies.can_read_agency(a.id))
  ) into v_metrics;

  select jsonb_build_object(
    'create',admin.has_permission('agencies.create'),
    'update',agencies.any_agency_permission('agencies.update','agency.profile.update'),
    'verify',admin.has_permission('agencies.verify'),
    'suspend',admin.has_permission('agencies.suspend'),
    'delete',admin.has_permission('agencies.delete'),
    'members_read',agencies.any_agency_permission('agencies.members.read','agency.members.read'),
    'members_manage',agencies.any_agency_permission('agencies.members.manage','agency.members.manage'),
    'relationships_read',agencies.any_agency_permission('agencies.relationships.read','agency.relationships.read'),
    'relationships_manage',agencies.any_agency_permission('agencies.relationships.manage','agency.relationships.manage'),
    'audit_read',agencies.any_agency_permission('agencies.audit.read','agency.audit.read'),
    'moderate',admin.has_permission('agencies.moderate'),
    'ownership_transfer',agencies.any_agency_permission('agencies.ownership.transfer','agency.ownership.transfer'),
    'documents_read',agencies.any_agency_permission('agencies.documents.read','agency.documents.read'),
    'documents_manage',agencies.any_agency_permission('agencies.documents.manage','agency.documents.write'),
    'settings_manage',agencies.any_agency_permission('agencies.settings.manage','agency.settings.manage')
  ) into v_capabilities;

  return jsonb_build_object(
    'rows',v_rows,'total',v_total,'metrics',v_metrics,'capabilities',v_capabilities,
    'limit',v_limit,'offset',v_offset,'page',floor(v_offset::numeric/v_limit)+1,
    'page_size',v_limit,'total_pages',greatest(1,ceil(v_total::numeric/v_limit))
  );
end $$;

create or replace function admin.agency_details(p_agency_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_platform_read boolean := admin.has_permission('agencies.read');
  v_agency_read boolean := agencies.has_agency_permission(p_agency_id, 'agency.profile.read');
  v_members_supported boolean;
  v_relationships_supported boolean;
  v_audit_supported boolean;
  v_verification_supported boolean;
  v_documents_supported boolean;
  v_settings_supported boolean;
  v_agency jsonb;
  v_members jsonb := '[]'::jsonb;
  v_invitations jsonb := '[]'::jsonb;
  v_roles jsonb := '[]'::jsonb;
  v_brands jsonb := '[]'::jsonb;
  v_creators jsonb := '[]'::jsonb;
  v_campaigns jsonb := '[]'::jsonb;
  v_campaign_team jsonb := '[]'::jsonb;
  v_activity jsonb := '[]'::jsonb;
  v_audit jsonb := '[]'::jsonb;
  v_reviews jsonb := '[]'::jsonb;
  v_documents jsonb := '[]'::jsonb;
  v_settings jsonb := '[]'::jsonb;
  v_capabilities jsonb;
begin
  if p_agency_id is null then raise exception 'invalid_agency_id'; end if;
  if not (v_platform_read or v_agency_read) then raise exception 'not_authorized'; end if;

  select row_to_json(q) into v_agency from (
    select a.id,a.agency_name,a.legal_name,a.slug,a.description,a.website,a.business_email,
      a.business_phone,a.country,a.state,a.city,a.address,a.logo_url,a.business_type,a.registration_number,
      a.verification_status,a.account_status,a.onboarding_status,a.created_at,a.updated_at,a.created_by,
      a.verified_by,a.verified_at,a.suspended_at,a.suspension_reason,a.rejection_reason,
      (select count(*)::int from agencies.agency_members m where m.agency_id=a.id and m.membership_status='active') as member_count,
      (select count(*)::int from agencies.agency_brand_relationships r where r.agency_id=a.id and r.status in ('pending','active','paused')) as brand_count,
      (select count(*)::int from agencies.agency_creator_relationships r where r.agency_id=a.id and r.status in ('requested','pending','approved','active')) as creator_count,
      (select count(*)::int from agencies.agency_campaign_relationships r where r.agency_id=a.id and r.status in ('assigned','active','paused')) as campaign_count
    from agencies.agencies a where a.id=p_agency_id and a.account_status<>'deleted'
  ) q;
  if v_agency is null then raise exception 'agency_not_found'; end if;

  v_members_supported := (v_platform_read and admin.has_permission('agencies.members.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.members.read');
  v_relationships_supported := (v_platform_read and admin.has_permission('agencies.relationships.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.relationships.read');
  v_audit_supported := (v_platform_read and admin.has_permission('agencies.audit.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.audit.read');
  v_verification_supported := admin.has_permission('agencies.verify') or admin.has_permission('agencies.audit.read');
  v_documents_supported := (v_platform_read and admin.has_permission('agencies.documents.read'))
    or agencies.has_agency_permission(p_agency_id, 'agency.documents.read');
  v_settings_supported := (v_platform_read and admin.has_permission('agencies.settings.manage'))
    or agencies.has_agency_permission(p_agency_id, 'agency.settings.manage');

  if v_members_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_members from (
      select m.id,m.agency_id,m.user_id,m.agency_role,m.membership_status,m.invited_by,m.joined_at,m.created_at,m.updated_at,m.removed_at,
        u.email as member_email,coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name') as member_name
      from agencies.agency_members m left join auth.users u on u.id=m.user_id
      where m.agency_id=p_agency_id order by m.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_invitations from (
      select i.id,i.agency_id,i.email,i.invited_user_id,i.agency_role,i.status,i.expires_at,
        i.accepted_at,i.revoked_at,i.created_at,i.updated_at
      from agencies.agency_invitations i where i.agency_id=p_agency_id order by i.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.key), '[]'::jsonb) into v_roles from (
      select r.key,r.name,r.description from agencies.agency_roles r order by r.key
    ) q;
  end if;

  if v_relationships_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_brands from (
      select r.id,r.agency_id,r.brand_id,b.name as brand_name,b.status as brand_status,r.status,r.exclusive,
        r.start_date,r.end_date,r.assigned_account_manager,r.relationship_reference,r.created_by,r.created_at,r.updated_at,r.ended_at
      from agencies.agency_brand_relationships r join app_preview.brands b on b.id=r.brand_id
      where r.agency_id=p_agency_id order by r.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_creators from (
      select r.id,r.agency_id,r.creator_id,c.name as creator_name,c.status as creator_status,r.status,r.exclusive,
        r.contract_start_date,r.contract_end_date,r.commission_rate,r.assigned_account_manager,r.requested_by,
        r.reviewed_by,r.reviewed_at,r.created_at,r.updated_at,r.ended_at
      from agencies.agency_creator_relationships r join app_preview.creators c on c.id=r.creator_id
      where r.agency_id=p_agency_id order by r.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_campaigns from (
      select r.id,r.agency_id,r.campaign_id,c.title as campaign_title,c.business_name,c.status as campaign_status,
        r.status,r.responsibilities,r.performance_visibility,r.assigned_by,r.created_at,r.updated_at,r.started_at,r.ended_at
      from agencies.agency_campaign_relationships r join app_preview.campaigns c on c.id=r.campaign_id
      where r.agency_id=p_agency_id order by r.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_campaign_team from (
      select t.relationship_id,t.member_id,m.user_id as member_user_id,m.agency_role,t.responsibilities,
        t.performance_visibility,t.created_at
      from agencies.agency_campaign_team_members t
      join agencies.agency_members m on m.id=t.member_id and m.agency_id=t.agency_id
      where t.agency_id=p_agency_id order by t.created_at desc limit 200
    ) q;
  end if;

  if v_audit_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_activity from (
      select e.id,e.agency_id,e.actor_user_id,e.action,e.entity_type,e.entity_id,e.created_at
      from agencies.agency_activity e where e.agency_id=p_agency_id order by e.created_at desc limit 200
    ) q;
    select coalesce(jsonb_agg(row_to_json(q) order by q.occurred_at desc), '[]'::jsonb) into v_audit from (
      select l.id,l.agency_id,l.actor_user_id,l.action,l.resource_type,l.resource_id,l.outcome,l.occurred_at
      from agencies.agency_audit_logs l where l.agency_id=p_agency_id order by l.occurred_at desc limit 200
    ) q;
  end if;

  if v_verification_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.reviewed_at desc), '[]'::jsonb) into v_reviews from (
      select v.id,v.agency_id,v.status,v.checklist,v.reviewer,v.reviewed_at,v.reason,v.internal_notes,v.created_at
      from agencies.agency_verification_reviews v where v.agency_id=p_agency_id order by v.reviewed_at desc limit 100
    ) q;
  end if;

  if v_documents_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.created_at desc), '[]'::jsonb) into v_documents from (
      select d.id,d.agency_id,d.document_type,d.object_path,d.uploaded_by,d.created_at
      from agencies.agency_documents d where d.agency_id=p_agency_id order by d.created_at desc limit 100
    ) q;
  end if;

  if v_settings_supported then
    select coalesce(jsonb_agg(row_to_json(q) order by q.key), '[]'::jsonb) into v_settings from (
      select s.agency_id,s.key,s.value,s.updated_by,s.updated_at
      from agencies.agency_settings s where s.agency_id=p_agency_id order by s.key
    ) q;
  end if;

  select jsonb_build_object(
    'update',agencies.authorize_agency(p_agency_id,'agencies.update','agency.profile.update'),
    'verify',admin.has_permission('agencies.verify'),
    'suspend',admin.has_permission('agencies.suspend'),
    'delete',admin.has_permission('agencies.delete'),
    'members_read',v_members_supported,
    'members_manage',agencies.authorize_agency(p_agency_id,'agencies.members.manage','agency.members.manage'),
    'relationships_read',v_relationships_supported,
    'relationships_manage',agencies.authorize_agency(p_agency_id,'agencies.relationships.manage','agency.relationships.manage'),
    'audit_read',v_audit_supported,
    'moderate',admin.has_permission('agencies.moderate'),
    'ownership_transfer',agencies.authorize_agency(p_agency_id,'agencies.ownership.transfer','agency.ownership.transfer'),
    'documents_read',v_documents_supported,
    'documents_manage',agencies.authorize_agency(p_agency_id,'agencies.documents.manage','agency.documents.write'),
    'settings_manage',v_settings_supported
  ) into v_capabilities;

  return jsonb_build_object(
    'agency',v_agency,'members',v_members,'invitations',v_invitations,'roles',v_roles,
    'brands',v_brands,'creators',v_creators,'campaigns',v_campaigns,'campaign_team',v_campaign_team,
    'activity',v_activity,'audit',v_audit,'verification_reviews',v_reviews,'documents',v_documents,
    'settings',v_settings,'capabilities',v_capabilities,'members_supported',v_members_supported,
    'relationships_supported',v_relationships_supported,'audit_supported',v_audit_supported,
    'verification_supported',v_verification_supported,'documents_supported',v_documents_supported,
    'settings_supported',v_settings_supported
  );
end $$;

revoke all on function admin.agency_directory(jsonb),admin.agency_details(uuid) from public,anon,authenticated,service_role;
grant execute on function admin.agency_directory(jsonb),admin.agency_details(uuid) to authenticated;
notify pgrst, 'reload schema';
