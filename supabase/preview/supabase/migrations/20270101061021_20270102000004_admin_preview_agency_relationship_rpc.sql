-- Preview-only explicit agency relationship writes.
-- Source marketplace rows are referenced, never copied or automatically assigned.

do $$ begin
  if to_regclass('app_preview.brands') is null or to_regclass('app_preview.creators') is null or to_regclass('app_preview.campaigns') is null then
    raise exception 'preview_only_application_schema_required';
  end if;
  if to_regclass('public.brands') is not null or to_regclass('public.creators') is not null or to_regclass('public.campaigns') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
  if to_regclass('agencies.agency_brand_relationships') is null then raise exception 'agency_schema_not_connected'; end if;
end $$;

create or replace function admin.agency_relationship_mutate(p_kind text, p_operation text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_agency_id uuid;
  v_relationship_agency uuid;
  v_relationship_id uuid;
  v_target_id uuid;
  v_member_id uuid;
  v_member_text text;
  v_status text;
  v_new_status text;
  v_current_status text;
  v_exclusive boolean;
  v_performance boolean;
  v_start_date date;
  v_end_date date;
  v_manager uuid;
  v_reference text;
  v_commission_text text;
  v_commission numeric(5,2);
  v_responsibilities text;
  v_reason text;
  v_member_ids jsonb;
  v_count integer := 0;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  if p_kind not in ('brand','creator','campaign') or p_operation not in ('create','update','approve','reject','end','remove','assign_team','remove_team') then
    raise exception 'unsupported_relationship_action';
  end if;
  if p_operation in ('assign_team','remove_team') and p_kind <> 'campaign' then raise exception 'unsupported_relationship_action'; end if;
  if p_operation in ('approve','reject') and p_kind <> 'creator' then raise exception 'unsupported_relationship_action'; end if;
  if p_operation = 'remove' and p_kind <> 'campaign' then raise exception 'unsupported_relationship_action'; end if;

  if p_operation = 'create' then
    if p_kind = 'brand' then
      perform agencies.assert_payload_keys(p_payload,array['agencyId','targetId','exclusive','startDate','endDate','accountManagerId','relationshipReference']);
    elsif p_kind = 'creator' then
      perform agencies.assert_payload_keys(p_payload,array['agencyId','targetId','exclusive','startDate','endDate','commissionRate','accountManagerId']);
    else
      perform agencies.assert_payload_keys(p_payload,array['agencyId','targetId','responsibilities','performanceVisibility']);
    end if;
    v_agency_id := agencies.payload_uuid(p_payload,'agencyId');
    v_target_id := agencies.payload_uuid(p_payload,'targetId');
    if v_agency_id is null or v_target_id is null then raise exception 'invalid_relationship_target'; end if;
    if not agencies.authorize_agency(v_agency_id,'agencies.relationships.manage','agency.relationships.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    if p_kind = 'brand' and not exists (select 1 from app_preview.brands where id=v_target_id) then raise exception 'brand_not_found'; end if;
    if p_kind = 'creator' and not exists (select 1 from app_preview.creators where id=v_target_id) then raise exception 'creator_not_found'; end if;
    if p_kind = 'campaign' and not exists (select 1 from app_preview.campaigns where id=v_target_id) then raise exception 'campaign_not_found'; end if;

    v_exclusive := coalesce(agencies.payload_boolean(p_payload,'exclusive'),false);
    v_performance := coalesce(agencies.payload_boolean(p_payload,'performanceVisibility'),false);
    v_manager := agencies.payload_uuid(p_payload,'accountManagerId');
    v_reference := agencies.payload_text(p_payload,'relationshipReference',200,false);
    v_responsibilities := agencies.payload_text(p_payload,'responsibilities',2000,false);
    v_start_date := null; v_end_date := null;
    if nullif(p_payload->>'startDate','') is not null then
      begin v_start_date := (p_payload->>'startDate')::date;
      exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
    end if;
    if nullif(p_payload->>'endDate','') is not null then
      begin v_end_date := (p_payload->>'endDate')::date;
      exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
    end if;
    if v_start_date is not null and v_end_date is not null and v_end_date < v_start_date then raise exception 'invalid_relationship_date'; end if;
    v_commission_text := agencies.payload_text(p_payload,'commissionRate',10,false);
    if v_commission_text is not null then
      if v_commission_text !~ '^[0-9]+(?:\.[0-9]{1,2})?$' then raise exception 'invalid_commission_rate'; end if;
      v_commission := v_commission_text::numeric;
      if v_commission < 0 or v_commission > 100 then raise exception 'invalid_commission_rate'; end if;
    end if;

    if p_kind = 'brand' then
      insert into agencies.agency_brand_relationships (agency_id,brand_id,status,exclusive,start_date,end_date,assigned_account_manager,relationship_reference,created_by)
      values (v_agency_id,v_target_id,'pending',v_exclusive,v_start_date,v_end_date,v_manager,v_reference,v_uid) returning id into v_relationship_id;
    elsif p_kind = 'creator' then
      insert into agencies.agency_creator_relationships (agency_id,creator_id,status,exclusive,contract_start_date,contract_end_date,commission_rate,assigned_account_manager,requested_by)
      values (v_agency_id,v_target_id,'requested',v_exclusive,v_start_date,v_end_date,v_commission,v_manager,v_uid) returning id into v_relationship_id;
    else
      insert into agencies.agency_campaign_relationships (agency_id,campaign_id,status,responsibilities,performance_visibility,assigned_by)
      values (v_agency_id,v_target_id,'assigned',v_responsibilities,v_performance,v_uid) returning id into v_relationship_id;
    end if;
    perform agencies.record_agency_event(v_agency_id,'agency.'||p_kind||'.relationship.requested','agency_'||p_kind||'_relationship',v_relationship_id::text,jsonb_build_object('target_id',v_target_id));
    return jsonb_build_object('id',v_relationship_id,'agency_id',v_agency_id,'status',case p_kind when 'brand' then 'pending' when 'creator' then 'requested' else 'assigned' end);
  end if;

  v_relationship_id := agencies.payload_uuid(p_payload,'relationshipId');
  if v_relationship_id is null then raise exception 'invalid_relationship_id'; end if;
  if p_operation in ('assign_team','remove_team') then
    perform agencies.assert_payload_keys(p_payload,case when p_operation='assign_team'
      then array['relationshipId','agencyId','memberIds','responsibilities','performanceVisibility']
      else array['relationshipId','agencyId','memberId'] end);
  elsif p_operation in ('approve','reject') then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','reason']);
  elsif p_operation in ('end','remove') then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId']);
  elsif p_kind = 'brand' then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','status','exclusive','startDate','endDate','accountManagerId','relationshipReference']);
  elsif p_kind = 'creator' then
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','status','exclusive','startDate','endDate','commissionRate','accountManagerId']);
  else
    perform agencies.assert_payload_keys(p_payload,array['relationshipId','agencyId','status','responsibilities','performanceVisibility']);
  end if;

  if p_kind = 'brand' then
    select agency_id,status into v_relationship_agency,v_current_status from agencies.agency_brand_relationships where id=v_relationship_id for update;
  elsif p_kind = 'creator' then
    select agency_id,status into v_relationship_agency,v_current_status from agencies.agency_creator_relationships where id=v_relationship_id for update;
  else
    select agency_id,status into v_relationship_agency,v_current_status from agencies.agency_campaign_relationships where id=v_relationship_id for update;
  end if;
  if not found then raise exception 'relationship_not_found'; end if;
  v_agency_id := agencies.payload_uuid(p_payload,'agencyId');
  if v_agency_id is not null and v_agency_id <> v_relationship_agency then raise exception 'cross_agency_relationship'; end if;
  v_agency_id := v_relationship_agency;
  if not agencies.authorize_agency(v_agency_id,'agencies.relationships.manage','agency.relationships.manage') then raise exception 'not_authorized'; end if;
  perform agencies.assert_agency_active(v_agency_id);
  if v_current_status in ('ended','removed','rejected','completed') then raise exception 'invalid_relationship_transition'; end if;

  if p_operation in ('assign_team','remove_team') then
    if p_operation = 'remove_team' then
      v_member_id := agencies.payload_uuid(p_payload,'memberId');
      if v_member_id is null then raise exception 'invalid_member_id'; end if;
      delete from agencies.agency_campaign_team_members where relationship_id=v_relationship_id and agency_id=v_agency_id and member_id=v_member_id;
      if not found then raise exception 'campaign_team_member_not_found'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.campaign.team_member_removed','agency_campaign_relationship',v_relationship_id::text,jsonb_build_object('member_id',v_member_id));
      return jsonb_build_object('id',v_relationship_id,'member_id',v_member_id,'removed',true);
    end if;
    v_member_ids := p_payload->'memberIds';
    if v_member_ids is null or jsonb_typeof(v_member_ids) <> 'array' or jsonb_array_length(v_member_ids) < 1 or jsonb_array_length(v_member_ids) > 100 then
      raise exception 'invalid_campaign_team';
    end if;
    v_performance := coalesce(agencies.payload_boolean(p_payload,'performanceVisibility'),false);
    v_responsibilities := agencies.payload_text(p_payload,'responsibilities',2000,false);
    for v_member_text in select value from jsonb_array_elements_text(v_member_ids) loop
      begin v_member_id := v_member_text::uuid;
      exception when invalid_text_representation then raise exception 'invalid_member_id'; end;
      if not exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id and membership_status='active') then
        raise exception 'cross_agency_campaign_assignment';
      end if;
      insert into agencies.agency_campaign_team_members (relationship_id,agency_id,member_id,responsibilities,performance_visibility)
      values (v_relationship_id,v_agency_id,v_member_id,v_responsibilities,v_performance)
      on conflict (relationship_id,member_id) do update set responsibilities=excluded.responsibilities,performance_visibility=excluded.performance_visibility;
      v_count := v_count + 1;
    end loop;
    perform agencies.record_agency_event(v_agency_id,'agency.campaign.team_assigned','agency_campaign_relationship',v_relationship_id::text,jsonb_build_object('assigned_count',v_count));
    return jsonb_build_object('id',v_relationship_id,'assigned_count',v_count);
  end if;

  v_exclusive := agencies.payload_boolean(p_payload,'exclusive');
  v_performance := agencies.payload_boolean(p_payload,'performanceVisibility');
  v_manager := agencies.payload_uuid(p_payload,'accountManagerId');
  v_reference := agencies.payload_text(p_payload,'relationshipReference',200,false);
  v_responsibilities := agencies.payload_text(p_payload,'responsibilities',2000,false);
  v_reason := agencies.payload_text(p_payload,'reason',2000,false);
  v_start_date := null; v_end_date := null;
  if nullif(p_payload->>'startDate','') is not null then
    begin v_start_date := (p_payload->>'startDate')::date;
    exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
  end if;
  if nullif(p_payload->>'endDate','') is not null then
    begin v_end_date := (p_payload->>'endDate')::date;
    exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_relationship_date'; end;
  end if;
  if v_start_date is not null and v_end_date is not null and v_end_date < v_start_date then raise exception 'invalid_relationship_date'; end if;
  v_commission_text := agencies.payload_text(p_payload,'commissionRate',10,false);
  if v_commission_text is not null then
    if v_commission_text !~ '^[0-9]+(?:\.[0-9]{1,2})?$' then raise exception 'invalid_commission_rate'; end if;
    v_commission := v_commission_text::numeric;
    if v_commission < 0 or v_commission > 100 then raise exception 'invalid_commission_rate'; end if;
  end if;

  if p_operation = 'approve' then
    if v_current_status not in ('requested','pending') then raise exception 'invalid_relationship_transition'; end if;
    v_new_status := 'approved';
  elsif p_operation = 'reject' then
    if v_current_status not in ('requested','pending') then raise exception 'invalid_relationship_transition'; end if;
    if v_reason is null or v_reason = '' then raise exception 'reason_required'; end if;
    v_new_status := 'rejected';
  elsif p_operation = 'end' then
    v_new_status := case p_kind when 'campaign' then 'completed' else 'ended' end;
  elsif p_operation = 'remove' then
    v_new_status := 'removed';
  else
    v_new_status := coalesce(agencies.payload_text(p_payload,'status',30,false),v_current_status);
  end if;

  if p_kind = 'brand' and v_new_status not in ('pending','active','paused','ended') then raise exception 'invalid_relationship_status'; end if;
  if p_kind = 'creator' and v_new_status not in ('requested','pending','approved','active','rejected','ended') then raise exception 'invalid_relationship_status'; end if;
  if p_kind = 'campaign' and v_new_status not in ('assigned','active','paused','completed','removed') then raise exception 'invalid_relationship_status'; end if;
  if p_operation = 'update' and p_kind = 'creator' and v_new_status <> v_current_status
     and not (v_current_status = 'approved' and v_new_status = 'active') then
    raise exception 'invalid_relationship_transition';
  end if;

  if p_kind = 'brand' then
    update agencies.agency_brand_relationships set
      status=v_new_status,
      exclusive=case when p_payload ? 'exclusive' then v_exclusive else exclusive end,
      start_date=case when p_payload ? 'startDate' then v_start_date else start_date end,
      end_date=case when p_payload ? 'endDate' then v_end_date else end_date end,
      assigned_account_manager=case when p_payload ? 'accountManagerId' then v_manager else assigned_account_manager end,
      relationship_reference=case when p_payload ? 'relationshipReference' then v_reference else relationship_reference end,
      ended_at=case when v_new_status='ended' then now() else ended_at end
    where id=v_relationship_id;
  elsif p_kind = 'creator' then
    update agencies.agency_creator_relationships set
      status=v_new_status,
      exclusive=case when p_payload ? 'exclusive' then v_exclusive else exclusive end,
      contract_start_date=case when p_payload ? 'startDate' then v_start_date else contract_start_date end,
      contract_end_date=case when p_payload ? 'endDate' then v_end_date else contract_end_date end,
      commission_rate=case when p_payload ? 'commissionRate' then v_commission else commission_rate end,
      assigned_account_manager=case when p_payload ? 'accountManagerId' then v_manager else assigned_account_manager end,
      reviewed_by=case when p_operation in ('approve','reject') then v_uid else reviewed_by end,
      reviewed_at=case when p_operation in ('approve','reject') then now() else reviewed_at end,
      ended_at=case when v_new_status='ended' then now() else ended_at end
    where id=v_relationship_id;
  else
    update agencies.agency_campaign_relationships set
      status=v_new_status,
      responsibilities=case when p_payload ? 'responsibilities' then v_responsibilities else responsibilities end,
      performance_visibility=case when p_payload ? 'performanceVisibility' then v_performance else performance_visibility end,
      started_at=case when v_new_status='active' and started_at is null then now() else started_at end,
      ended_at=case when v_new_status in ('completed','removed') then now() else ended_at end
    where id=v_relationship_id;
  end if;
  perform agencies.record_agency_event(v_agency_id,'agency.'||p_kind||'.relationship.'||p_operation,'agency_'||p_kind||'_relationship',v_relationship_id::text,jsonb_build_object('status',v_new_status,'reason',v_reason));
  return jsonb_build_object('id',v_relationship_id,'agency_id',v_agency_id,'status',v_new_status);
end $$;

revoke all on function admin.agency_relationship_mutate(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function admin.agency_relationship_mutate(text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
