-- Preview-only invitation acceptance and private document registration.

do $$ begin
  if to_regclass('agencies.agencies') is null or to_regclass('agencies.agency_invitations') is null then
    raise exception 'agency_schema_not_connected';
  end if;
  if to_regclass('public.brands') is not null or to_regclass('public.creators') is not null or to_regclass('public.campaigns') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
end $$;

create or replace function admin.agency_accept_invitation(p_invitation_id uuid, p_token_hash bytea default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_auth_email text;
  v_email_confirmed boolean;
  v_invited_user uuid;
  v_invited_by uuid;
  v_agency uuid;
  v_role text;
  v_status text;
  v_expires timestamptz;
  v_hash bytea;
  v_member_id uuid;
  v_member_status text;
  v_already_member boolean := false;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_invitation_id is null then raise exception 'invalid_invitation_id'; end if;
  if not agencies.has_secure_session() then raise exception 'invitation_requires_aal2_mfa'; end if;

  select agency_id,email,invited_user_id,invited_by,agency_role,status,expires_at,token_hash
    into v_agency,v_email,v_invited_user,v_invited_by,v_role,v_status,v_expires,v_hash
    from agencies.agency_invitations where id=p_invitation_id for update;
  if not found then raise exception 'invitation_not_found'; end if;
  if v_status not in ('pending','expired') then raise exception 'invalid_invitation_transition'; end if;
  if v_expires is not null and v_expires <= now() then
    update agencies.agency_invitations set status='expired',updated_at=now() where id=p_invitation_id;
    raise exception 'invitation_expired';
  end if;
  if not exists (select 1 from agencies.agencies where id=v_agency and account_status='active') then
    if exists (select 1 from agencies.agencies where id=v_agency) then raise exception 'agency_suspended'; end if;
    raise exception 'agency_not_found';
  end if;
  if v_invited_user is not null and v_invited_user <> v_uid then raise exception 'invitation_user_mismatch'; end if;

  select lower(email),email_confirmed_at is not null into v_auth_email,v_email_confirmed from auth.users where id=v_uid;
  if not found or not v_email_confirmed or v_auth_email <> v_email then raise exception 'invitation_email_mismatch'; end if;

  -- p_token_hash is a SHA-256 digest computed by the server-side mail worker;
  -- neither this function nor its response accepts or returns a raw token.
  if v_hash is not null then
    if p_token_hash is null or length(p_token_hash) <> 32 or p_token_hash <> v_hash then
      raise exception 'invitation_token_invalid';
    end if;
  elsif p_token_hash is not null then
    raise exception 'invitation_token_not_supported_for_identity_bound_invite';
  end if;

  select id,membership_status into v_member_id,v_member_status
    from agencies.agency_members where agency_id=v_agency and user_id=v_uid;
  if found and v_member_status = 'active' then
    v_already_member := true;
  elsif found and v_member_status = 'suspended' then
    raise exception 'membership_suspended';
  elsif found then
    update agencies.agency_members set
      agency_role=v_role,membership_status='active',joined_at=now(),removed_at=null,removed_by=null,updated_at=now()
    where id=v_member_id and agency_id=v_agency returning id into v_member_id;
  else
    insert into agencies.agency_members (agency_id,user_id,agency_role,membership_status,invited_by,joined_at)
    values (v_agency,v_uid,v_role,'active',v_invited_by,now()) returning id into v_member_id;
  end if;
  if v_member_id is null then raise exception 'agency_member_not_found'; end if;

  update agencies.agency_invitations set
    status='accepted',accepted_at=now(),accepted_auth_user_id=v_uid,updated_at=now()
  where id=p_invitation_id;
  if not v_already_member then
    perform agencies.record_agency_event(v_agency,'agency.member.invitation_accepted','agency_member',v_member_id::text,'{}'::jsonb);
  end if;
  return jsonb_build_object('agency_id',v_agency,'membership_id',v_member_id,'membership_status','active','already_member',v_already_member);
end $$;

create or replace function admin.agency_register_document(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v_uid uuid := auth.uid();
  v_agency uuid;
  v_type text;
  v_path text;
  v_prefix text;
  v_filename text;
  v_id uuid;
begin
  if v_uid is null then raise exception 'unauthenticated'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then raise exception 'invalid_agency_payload'; end if;
  perform agencies.assert_payload_keys(p_payload,array['agencyId','documentType','objectPath']);
  v_agency := agencies.payload_uuid(p_payload,'agencyId');
  v_type := agencies.payload_text(p_payload,'documentType',80,true);
  v_path := agencies.payload_text(p_payload,'objectPath',1000,true);
  if v_agency is null then raise exception 'invalid_agency_id'; end if;
  if v_type not in ('registration','gst','pan','trade_license','tax_certificate','identity','ownership_proof','other') then raise exception 'invalid_document_type'; end if;
  if not agencies.authorize_agency(v_agency,'agencies.documents.manage','agency.documents.write') then raise exception 'not_authorized'; end if;
  perform agencies.assert_agency_active(v_agency);

  v_prefix := v_agency::text || '/';
  v_filename := substring(v_path from char_length(v_prefix) + 1);
  if not starts_with(v_path,v_prefix) or v_filename is null or v_filename = ''
     or v_filename like '%/%' or v_filename like '%..%'
     or v_filename !~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' then
    raise exception 'invalid_document_path';
  end if;
  if not exists (select 1 from storage.buckets where id='agency-verification' and public=false) then
    raise exception 'agency_verification_bucket_must_be_private';
  end if;
  -- The object must already exist and belong to the authenticated uploader.
  -- A caller cannot register another agency's object by guessing its key.
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id='agency-verification' and o.name=v_path
      and (o.owner=v_uid or o.owner_id=v_uid::text)
  ) then raise exception 'document_object_not_owned'; end if;

  insert into agencies.agency_documents (agency_id,document_type,object_path,uploaded_by)
  values (v_agency,v_type,v_path,v_uid) returning id into v_id;
  perform agencies.record_agency_event(v_agency,'agency.document.registered','agency_document',v_id::text,'{}'::jsonb);
  return jsonb_build_object('id',v_id,'agency_id',v_agency,'document_type',v_type);
end $$;

revoke all on function admin.agency_accept_invitation(uuid,bytea),admin.agency_register_document(jsonb) from public,anon,authenticated,service_role;
grant execute on function admin.agency_accept_invitation(uuid,bytea),admin.agency_register_document(jsonb) to authenticated;
notify pgrst, 'reload schema';
