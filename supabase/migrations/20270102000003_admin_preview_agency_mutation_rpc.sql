-- Preview-only Agency Management profile, team, moderation and settings writes.
-- Every branch repeats authorization and uses auth.uid() as the actor.

do $$ begin
  if to_regclass('agencies.agencies') is null or to_regclass('agencies.agency_members') is null then
    raise exception 'agency_schema_not_connected';
  end if;
  if to_regclass('public.brands') is not null or to_regclass('public.creators') is not null or to_regclass('public.campaigns') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
end $$;

create or replace function agencies.assert_payload_keys(p_payload jsonb, p_allowed text[]) returns void
language plpgsql stable set search_path='' as $$
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  if exists (select 1 from jsonb_object_keys(p_payload) k where not (k = any(p_allowed))) then
    raise exception 'validation_failed';
  end if;
end $$;

create or replace function admin.agency_mutate(p_action text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_agency_id uuid;
  v_id uuid;
  v_member_id uuid;
  v_owner_id uuid;
  v_invited_user_id uuid;
  v_auth_email text;
  v_email_confirmed boolean;
  v_name text;
  v_slug text;
  v_email text;
  v_role text;
  v_reason text;
  v_notes text;
  v_decision text;
  v_current_status text;
  v_current_account text;
  v_previous_verification text;
  v_result uuid;
  v_token_hash_hex text;
  v_token_hash bytea;
  v_expires timestamptz;
  v_invitation_agency uuid;
  v_invitation_status text;
  v_settings jsonb;
  v_key text;
  v_value jsonb;
  v_updated_keys jsonb := '[]'::jsonb;
  v_owner_count integer;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  if p_action is null or p_action not in (
    'create','update','review','suspend','reactivate','delete','flag','invite','resend_invitation',
    'revoke_invitation','change_member_role','remove_member','transfer_ownership','update_settings'
  ) then raise exception 'unsupported_action'; end if;

  if p_action = 'create' then
    if not admin.has_permission('agencies.create') then raise exception 'not_authorized'; end if;
    perform agencies.assert_payload_keys(p_payload, array[
      'agencyName','legalName','slug','description','website','businessEmail','businessPhone','country','state','city',
      'address','logoUrl','businessType','registrationNumber','ownerUserId'
    ]);
    v_name := agencies.payload_text(p_payload, 'agencyName', 160, true);
    v_slug := lower(agencies.payload_text(p_payload, 'slug', 180, false));
    if v_slug is not null and v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then raise exception 'invalid_agency_slug'; end if;
    if v_slug is null or v_slug = '' then
      v_slug := trim(lower(regexp_replace(v_name, '[^a-z0-9]+', '-', 'g')), '-');
      if v_slug = '' or char_length(v_slug) > 150 then v_slug := 'agency-' || left(pg_catalog.gen_random_uuid()::text, 8); end if;
      if exists (select 1 from agencies.agencies where slug = v_slug) then v_slug := v_slug || '-' || left(pg_catalog.gen_random_uuid()::text, 8); end if;
    elsif exists (select 1 from agencies.agencies where slug = v_slug) then
      raise exception 'agency_slug_taken';
    end if;
    v_email := lower(agencies.payload_text(p_payload, 'businessEmail', 320, false));
    if v_email is not null and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'validation_failed'; end if;
    if agencies.payload_text(p_payload, 'website', 500, false) is not null
       and agencies.payload_text(p_payload, 'website', 500, false) !~ '^https?://[^[:space:]]+$' then raise exception 'validation_failed'; end if;
    v_owner_id := agencies.payload_uuid(p_payload, 'ownerUserId');
    if v_owner_id is null then raise exception 'owner_required'; end if;
    select email_confirmed_at is not null into v_email_confirmed from auth.users where id = v_owner_id;
    if not found or not v_email_confirmed then raise exception 'invalid_owner'; end if;

    insert into agencies.agencies (
      agency_name,legal_name,slug,description,website,business_email,business_phone,country,state,city,address,
      logo_url,business_type,registration_number,created_by
    ) values (
      v_name,agencies.payload_text(p_payload,'legalName',180,false),v_slug,
      agencies.payload_text(p_payload,'description',4000,false),agencies.payload_text(p_payload,'website',500,false),v_email,
      agencies.payload_text(p_payload,'businessPhone',60,false),agencies.payload_text(p_payload,'country',100,false),
      agencies.payload_text(p_payload,'state',100,false),agencies.payload_text(p_payload,'city',100,false),
      agencies.payload_text(p_payload,'address',1000,false),agencies.payload_text(p_payload,'logoUrl',1000,false),
      agencies.payload_text(p_payload,'businessType',100,false),agencies.payload_text(p_payload,'registrationNumber',120,false),v_uid
    ) returning id into v_agency_id;
    insert into agencies.agency_members (agency_id,user_id,agency_role,membership_status,invited_by,joined_at)
    values (v_agency_id,v_owner_id,'owner','active',v_uid,now());
    perform agencies.record_agency_event(v_agency_id,'agency.created','agency',v_agency_id::text,jsonb_build_object('owner_assigned',true));
    return jsonb_build_object('id',v_agency_id,'agency_id',v_agency_id);
  end if;

  if p_action in ('update','review','suspend','reactivate','delete','flag','invite','resend_invitation','revoke_invitation','change_member_role','remove_member','transfer_ownership','update_settings') then
    v_agency_id := agencies.payload_uuid(p_payload,'agencyId');
    if v_agency_id is null then v_agency_id := agencies.payload_uuid(p_payload,'id'); end if;
    if v_agency_id is null then raise exception 'invalid_agency_id'; end if;
  end if;

  if p_action = 'update' then
    perform agencies.assert_payload_keys(p_payload, array[
      'agencyId','id','agencyName','legalName','slug','description','website','businessEmail','businessPhone','country',
      'state','city','address','logoUrl','businessType','registrationNumber'
    ]);
    if not agencies.authorize_agency(v_agency_id,'agencies.update','agency.profile.update') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    if p_payload ? 'slug' then
      v_slug := lower(agencies.payload_text(p_payload,'slug',180,true));
      if v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then raise exception 'invalid_agency_slug'; end if;
      if exists (select 1 from agencies.agencies where slug=v_slug and id<>v_agency_id) then raise exception 'agency_slug_taken'; end if;
    end if;
    v_email := lower(agencies.payload_text(p_payload,'businessEmail',320,false));
    if v_email is not null and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'validation_failed'; end if;
    if p_payload ? 'website' and agencies.payload_text(p_payload,'website',500,false) is not null
       and agencies.payload_text(p_payload,'website',500,false) !~ '^https?://[^[:space:]]+$' then raise exception 'validation_failed'; end if;
    update agencies.agencies a set
      agency_name=case when p_payload ? 'agencyName' then agencies.payload_text(p_payload,'agencyName',160,true) else a.agency_name end,
      legal_name=case when p_payload ? 'legalName' then agencies.payload_text(p_payload,'legalName',180,false) else a.legal_name end,
      slug=case when p_payload ? 'slug' then v_slug else a.slug end,
      description=case when p_payload ? 'description' then agencies.payload_text(p_payload,'description',4000,false) else a.description end,
      website=case when p_payload ? 'website' then agencies.payload_text(p_payload,'website',500,false) else a.website end,
      business_email=case when p_payload ? 'businessEmail' then v_email else a.business_email end,
      business_phone=case when p_payload ? 'businessPhone' then agencies.payload_text(p_payload,'businessPhone',60,false) else a.business_phone end,
      country=case when p_payload ? 'country' then agencies.payload_text(p_payload,'country',100,false) else a.country end,
      state=case when p_payload ? 'state' then agencies.payload_text(p_payload,'state',100,false) else a.state end,
      city=case when p_payload ? 'city' then agencies.payload_text(p_payload,'city',100,false) else a.city end,
      address=case when p_payload ? 'address' then agencies.payload_text(p_payload,'address',1000,false) else a.address end,
      logo_url=case when p_payload ? 'logoUrl' then agencies.payload_text(p_payload,'logoUrl',1000,false) else a.logo_url end,
      business_type=case when p_payload ? 'businessType' then agencies.payload_text(p_payload,'businessType',100,false) else a.business_type end,
      registration_number=case when p_payload ? 'registrationNumber' then agencies.payload_text(p_payload,'registrationNumber',120,false) else a.registration_number end
    where a.id=v_agency_id returning id into v_result;
    if v_result is null then raise exception 'agency_not_found'; end if;
    perform agencies.record_agency_event(v_agency_id,'agency.updated','agency',v_agency_id::text,jsonb_build_object('profile_update',true));
    return jsonb_build_object('id',v_agency_id,'updated',true);
  end if;

  if p_action = 'review' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','decision','reason','internalNotes','checklist']);
    if not admin.has_permission('agencies.verify') then raise exception 'not_authorized'; end if;
    select verification_status,account_status into v_current_status,v_current_account from agencies.agencies where id=v_agency_id for update;
    if not found then raise exception 'agency_not_found'; end if;
    if v_current_account <> 'active' then raise exception 'agency_suspended'; end if;
    v_decision := agencies.payload_text(p_payload,'decision',30,true);
    if v_decision not in ('pending','under_review','verified','rejected') then raise exception 'invalid_verification_decision'; end if;
    v_reason := agencies.payload_text(p_payload,'reason',2000,false);
    if v_decision = 'rejected' and v_reason is null then raise exception 'reason_required'; end if;
    v_notes := agencies.payload_text(p_payload,'internalNotes',4000,false);
    if p_payload ? 'checklist' and (p_payload->'checklist' is null or jsonb_typeof(p_payload->'checklist') <> 'object' or pg_column_size(p_payload->'checklist') > 8192) then
      raise exception 'invalid_checklist';
    end if;
    update agencies.agencies set
      verification_status=v_decision,
      verified_by=case when v_decision='verified' then v_uid else null end,
      verified_at=case when v_decision='verified' then now() else null end,
      rejection_reason=case when v_decision='rejected' then v_reason else null end,
      internal_review_notes=case when p_payload ? 'internalNotes' then v_notes else internal_review_notes end
    where id=v_agency_id;
    insert into agencies.agency_verification_reviews (agency_id,status,checklist,reviewer,reviewed_at,reason,internal_notes)
    values (v_agency_id,v_decision,coalesce(p_payload->'checklist','{}'::jsonb),v_uid,now(),v_reason,v_notes);
    perform agencies.record_agency_event(v_agency_id,'agency.verification.'||v_decision,'agency',v_agency_id::text,jsonb_build_object('decision',v_decision));
    return jsonb_build_object('id',v_agency_id,'verification_status',v_decision);
  end if;

  if p_action in ('suspend','reactivate') then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','reason']);
    if not admin.has_permission('agencies.suspend') then raise exception 'not_authorized'; end if;
    select account_status,verification_status into v_current_account,v_current_status from agencies.agencies where id=v_agency_id for update;
    if not found then raise exception 'agency_not_found'; end if;
    if p_action = 'suspend' then
      if v_current_account <> 'active' then raise exception 'invalid_agency_transition'; end if;
      v_reason := agencies.payload_text(p_payload,'reason',2000,true);
      update agencies.agencies set
        account_status='suspended',onboarding_status='suspended',suspended_at=now(),suspension_reason=v_reason,
        verification_status_before_suspension=case when verification_status='suspended' then verification_status_before_suspension else verification_status end,
        verification_status='suspended'
      where id=v_agency_id;
      perform agencies.record_agency_event(v_agency_id,'agency.suspended','agency',v_agency_id::text,'{}'::jsonb);
    else
      if v_current_account <> 'suspended' then raise exception 'invalid_agency_transition'; end if;
      select verification_status_before_suspension into v_previous_verification from agencies.agencies where id=v_agency_id;
      update agencies.agencies set
        account_status='active',onboarding_status='active',suspended_at=null,suspension_reason=null,
        verification_status=coalesce(v_previous_verification,'pending'),verification_status_before_suspension=null
      where id=v_agency_id;
      perform agencies.record_agency_event(v_agency_id,'agency.reactivated','agency',v_agency_id::text,'{}'::jsonb);
    end if;
    return jsonb_build_object('id',v_agency_id,'account_status',case when p_action='suspend' then 'suspended' else 'active' end);
  end if;

  if p_action = 'delete' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','reason']);
    if not admin.has_permission('agencies.delete') then raise exception 'not_authorized'; end if;
    v_reason := agencies.payload_text(p_payload,'reason',2000,false);
    update agencies.agencies set
      account_status='deleted',onboarding_status='deleted',deleted_at=now(),deletion_reason=v_reason,
      verification_status=case when verification_status='suspended' then coalesce(verification_status_before_suspension,'pending') else verification_status end,
      verification_status_before_suspension=null
    where id=v_agency_id and account_status<>'deleted' returning id into v_result;
    if v_result is null then raise exception 'agency_not_found_or_deleted'; end if;
    perform agencies.record_agency_event(v_agency_id,'agency.soft_deleted','agency',v_agency_id::text,'{}'::jsonb);
    return jsonb_build_object('id',v_agency_id,'deleted',true);
  end if;

  if p_action = 'flag' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','reason']);
    if not admin.has_permission('agencies.moderate') then raise exception 'not_authorized'; end if;
    v_reason := agencies.payload_text(p_payload,'reason',2000,true);
    perform agencies.assert_agency_active(v_agency_id);
    perform agencies.record_agency_event(v_agency_id,'agency.flagged','agency',v_agency_id::text,jsonb_build_object('reason',v_reason));
    return jsonb_build_object('id',v_agency_id,'flagged',true);
  end if;

  if p_action = 'invite' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','email','userId','role','tokenHash','expiresAt']);
    if not agencies.authorize_agency(v_agency_id,'agencies.members.manage','agency.members.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    v_email := lower(agencies.payload_text(p_payload,'email',320,true));
    if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'validation_failed'; end if;
    v_role := agencies.payload_text(p_payload,'role',80,true);
    if v_role = 'owner' then raise exception 'owner_must_be_existing_member'; end if;
    if not exists (select 1 from agencies.agency_roles where key=v_role) then raise exception 'invalid_agency_role'; end if;
    v_invited_user_id := agencies.payload_uuid(p_payload,'userId');
    if v_invited_user_id is not null then
      select lower(email),email_confirmed_at is not null into v_auth_email,v_email_confirmed from auth.users where id=v_invited_user_id;
      if not found or not v_email_confirmed then raise exception 'invitee_email_unverified'; end if;
      if v_auth_email <> v_email then raise exception 'invitation_identity_mismatch'; end if;
    else
      select id,email_confirmed_at is not null into v_invited_user_id,v_email_confirmed from auth.users where lower(email)=v_email limit 1;
      if found and not v_email_confirmed then raise exception 'invitee_email_unverified'; end if;
    end if;
    v_token_hash_hex := agencies.payload_text(p_payload,'tokenHash',64,false);
    if v_token_hash_hex is not null then
      if v_token_hash_hex !~ '^[0-9a-fA-F]{64}$' then raise exception 'invalid_invitation_token'; end if;
      v_token_hash := decode(v_token_hash_hex,'hex');
    end if;
    if v_invited_user_id is null and v_token_hash is null then raise exception 'invitee_auth_user_required'; end if;
    if v_invited_user_id is not null and exists (select 1 from agencies.agency_members where agency_id=v_agency_id and user_id=v_invited_user_id and membership_status='active') then
      raise exception 'duplicate_membership';
    end if;
    if exists (select 1 from agencies.agency_invitations where agency_id=v_agency_id and status='pending' and (email=v_email or (invited_user_id is not null and invited_user_id=v_invited_user_id))) then
      raise exception 'duplicate_active_invitation';
    end if;
    v_expires := now() + interval '7 days';
    if nullif(p_payload->>'expiresAt','') is not null then
      begin v_expires := (p_payload->>'expiresAt')::timestamptz;
      exception when invalid_text_representation or datetime_field_overflow then raise exception 'invalid_invitation_expiry'; end;
      if v_expires <= now() or v_expires > now() + interval '30 days' then raise exception 'invalid_invitation_expiry'; end if;
    end if;
    insert into agencies.agency_invitations (agency_id,email,invited_user_id,agency_role,invited_by,token_hash,expires_at)
    values (v_agency_id,v_email,v_invited_user_id,v_role,v_uid,v_token_hash,v_expires) returning id into v_id;
    perform agencies.record_agency_event(v_agency_id,'agency.member.invited','agency_invitation',v_id::text,jsonb_build_object('role',v_role,'delivery',case when v_token_hash is null then 'identity_bound' else 'token' end));
    return jsonb_build_object('id',v_id,'agency_id',v_agency_id,'status','pending','expires_at',v_expires,'delivery',case when v_token_hash is null then 'identity_bound' else 'token' end);
  end if;

  if p_action in ('resend_invitation','revoke_invitation') then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','invitationId','tokenHash']);
    v_id := agencies.payload_uuid(p_payload,'invitationId');
    if v_id is null then raise exception 'invalid_invitation_id'; end if;
    select agency_id,status into v_invitation_agency,v_invitation_status from agencies.agency_invitations where id=v_id for update;
    if not found then raise exception 'invitation_not_found'; end if;
    if v_agency_id is not null and v_agency_id <> v_invitation_agency then raise exception 'cross_agency_invitation'; end if;
    v_agency_id := v_invitation_agency;
    if not agencies.authorize_agency(v_agency_id,'agencies.members.manage','agency.members.manage') then raise exception 'not_authorized'; end if;
    if p_action = 'resend_invitation' then
      if v_invitation_status not in ('pending','expired') then raise exception 'invalid_invitation_transition'; end if;
      v_token_hash_hex := agencies.payload_text(p_payload,'tokenHash',64,false);
      if v_token_hash_hex is not null then
        if v_token_hash_hex !~ '^[0-9a-fA-F]{64}$' then raise exception 'invalid_invitation_token'; end if;
        v_token_hash := decode(v_token_hash_hex,'hex');
      end if;
      -- Refreshing an identity-bound invitation does not claim that email was
      -- sent. Token-based resend requires a fresh digest from the mail worker.
      update agencies.agency_invitations set status='pending',expires_at=now()+interval '7 days',revoked_at=null,
        token_hash=coalesce(v_token_hash,token_hash),updated_at=now() where id=v_id;
      perform agencies.record_agency_event(v_agency_id,'agency.invitation.refreshed','agency_invitation',v_id::text,jsonb_build_object('delivery','not_connected'));
      return jsonb_build_object('id',v_id,'status','pending','expires_at',now()+interval '7 days','delivery','not_connected');
    else
      if v_invitation_status not in ('pending','expired') then raise exception 'invalid_invitation_transition'; end if;
      update agencies.agency_invitations set status='revoked',revoked_at=now(),updated_at=now() where id=v_id;
      perform agencies.record_agency_event(v_agency_id,'agency.invitation.revoked','agency_invitation',v_id::text,'{}'::jsonb);
      return jsonb_build_object('id',v_id,'status','revoked');
    end if;
  end if;

  if p_action in ('change_member_role','remove_member','transfer_ownership') then
    v_member_id := agencies.payload_uuid(p_payload,'memberId');
    if p_action = 'transfer_ownership' then
      perform agencies.assert_payload_keys(p_payload,array['agencyId','id','newOwnerUserId']);
    else
      perform agencies.assert_payload_keys(p_payload,array['agencyId','id','memberId','role']);
      if v_member_id is null then raise exception 'invalid_member_id'; end if;
    end if;
    if not agencies.authorize_agency(v_agency_id,'agencies.members.manage','agency.members.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    perform 1 from agencies.agencies where id=v_agency_id for update;

    if p_action = 'transfer_ownership' then
      if not ((admin.has_permission('agencies.ownership.transfer') and admin.has_permission('agencies.members.manage'))
        or agencies.has_agency_permission(v_agency_id,'agency.ownership.transfer')) then raise exception 'not_authorized'; end if;
      v_owner_id := agencies.payload_uuid(p_payload,'newOwnerUserId');
      if v_owner_id is null then raise exception 'invalid_owner'; end if;
      if not exists (select 1 from agencies.agency_members where agency_id=v_agency_id and user_id=v_owner_id and membership_status='active' and agency_role<>'owner') then
        raise exception 'new_owner_must_be_active_member';
      end if;
      select count(*)::integer into v_owner_count from agencies.agency_members where agency_id=v_agency_id and agency_role='owner' and membership_status='active';
      if v_owner_count <> 1 then raise exception 'agency_requires_exactly_one_active_owner'; end if;
      update agencies.agency_members set agency_role='manager',updated_at=now()
      where agency_id=v_agency_id and agency_role='owner' and membership_status='active';
      update agencies.agency_members set agency_role='owner',membership_status='active',joined_at=coalesce(joined_at,now()),removed_at=null,removed_by=null,updated_at=now()
      where agency_id=v_agency_id and user_id=v_owner_id and membership_status='active';
      if not found then raise exception 'new_owner_must_be_active_member'; end if;
      select count(*)::integer into v_owner_count from agencies.agency_members where agency_id=v_agency_id and agency_role='owner' and membership_status='active';
      if v_owner_count <> 1 then raise exception 'agency_requires_exactly_one_active_owner'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.ownership.transferred','agency',v_agency_id::text,jsonb_build_object('new_owner_user_id',v_owner_id));
      return jsonb_build_object('id',v_agency_id,'new_owner_user_id',v_owner_id);
    end if;

    if not exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id) then raise exception 'agency_member_not_found'; end if;
    if p_action = 'change_member_role' then
      v_role := agencies.payload_text(p_payload,'role',80,true);
      if v_role = 'owner' then raise exception 'use_transfer_ownership'; end if;
      if not exists (select 1 from agencies.agency_roles where key=v_role) then raise exception 'invalid_agency_role'; end if;
      if exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id and agency_role='owner') then
        raise exception 'use_transfer_ownership';
      end if;
      update agencies.agency_members set agency_role=v_role,updated_at=now()
      where id=v_member_id and agency_id=v_agency_id and membership_status='active';
      if not found then raise exception 'invalid_member_transition'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.member.role_changed','agency_member',v_member_id::text,jsonb_build_object('role',v_role));
      return jsonb_build_object('id',v_member_id,'role',v_role);
    else
      if exists (select 1 from agencies.agency_members where id=v_member_id and agency_id=v_agency_id and agency_role='owner') then
        raise exception 'use_transfer_ownership';
      end if;
      update agencies.agency_members set membership_status='removed',removed_at=now(),removed_by=v_uid,updated_at=now()
      where id=v_member_id and agency_id=v_agency_id and membership_status='active';
      if not found then raise exception 'invalid_member_transition'; end if;
      perform agencies.record_agency_event(v_agency_id,'agency.member.removed','agency_member',v_member_id::text,'{}'::jsonb);
      return jsonb_build_object('id',v_member_id,'status','removed');
    end if;
  end if;

  if p_action = 'update_settings' then
    perform agencies.assert_payload_keys(p_payload,array['agencyId','id','settings']);
    if not agencies.authorize_agency(v_agency_id,'agencies.settings.manage','agency.settings.manage') then raise exception 'not_authorized'; end if;
    perform agencies.assert_agency_active(v_agency_id);
    v_settings := p_payload->'settings';
    if v_settings is null or jsonb_typeof(v_settings) <> 'object' or pg_column_size(v_settings) > 4096 then raise exception 'invalid_settings'; end if;
    if exists (select 1 from jsonb_object_keys(v_settings) k where not (k = any(array['default_currency','timezone','notifications_enabled','campaign_visibility']))) then
      raise exception 'invalid_settings';
    end if;
    for v_key in select jsonb_object_keys(v_settings) loop
      v_value := v_settings->v_key;
      if v_value = 'null'::jsonb then
        delete from agencies.agency_settings where agency_id=v_agency_id and key=v_key;
      else
        if v_key = 'default_currency' then
          if jsonb_typeof(v_value) <> 'string' or v_value #>> '{}' not in ('INR','USD','EUR','GBP','AUD','CAD','SGD') then raise exception 'invalid_settings'; end if;
        elsif v_key = 'timezone' then
          if jsonb_typeof(v_value) <> 'string' or v_value #>> '{}' not in ('UTC','Asia/Kolkata','Asia/Dubai','Europe/London','America/New_York','Australia/Sydney') then raise exception 'invalid_settings'; end if;
        elsif v_key = 'notifications_enabled' then
          if jsonb_typeof(v_value) <> 'boolean' then raise exception 'invalid_settings'; end if;
        elsif v_key = 'campaign_visibility' then
          if jsonb_typeof(v_value) <> 'string' or v_value #>> '{}' not in ('private','shared') then raise exception 'invalid_settings'; end if;
        else raise exception 'invalid_settings'; end if;
        insert into agencies.agency_settings (agency_id,key,value,updated_by,updated_at)
        values (v_agency_id,v_key,v_value,v_uid,now())
        on conflict (agency_id,key) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
      end if;
      v_updated_keys := v_updated_keys || jsonb_build_array(v_key);
    end loop;
    perform agencies.record_agency_event(v_agency_id,'agency.settings.updated','agency_settings',v_agency_id::text,jsonb_build_object('keys',v_updated_keys));
    return jsonb_build_object('id',v_agency_id,'updated_keys',v_updated_keys);
  end if;

  raise exception 'unsupported_action';
end $$;

revoke all on function agencies.assert_payload_keys(jsonb,text[]) from public,anon,authenticated,service_role;
revoke all on function admin.agency_mutate(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function admin.agency_mutate(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
