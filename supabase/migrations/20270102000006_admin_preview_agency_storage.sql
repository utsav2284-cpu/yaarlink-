-- Preview-only private document upload/read/failed-upload cleanup policies.
-- Production has a separate candidate migration and must not use this file.

do $$ begin
  if to_regclass('agencies.agencies') is null
     or to_regclass('agencies.agency_documents') is null
     or to_regprocedure('agencies.has_secure_session()') is null
     or to_regprocedure('agencies.has_agency_permission(uuid,text)') is null
     or to_regprocedure('admin.has_permission(text)') is null then
    raise exception 'preview_agency_schema_not_connected';
  end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise exception 'preview_storage_not_available';
  end if;
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='storage' and c.relname='objects' and c.relkind='r' and c.relrowsecurity
  ) then
    raise exception 'preview_storage_rls_required';
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname='storage' and tablename='objects'
      and policyname in ('agency_verification_objects_upload','agency_verification_objects_read','agency_verification_objects_delete')
  ) then
    raise exception 'preview_agency_storage_policy_already_exists';
  end if;
  if to_regprocedure('public.preview_admin_agency_storage_allowed(text,text)') is not null then
    raise exception 'preview_agency_storage_rpc_already_exists';
  end if;
end $$;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('agency-verification','agency-verification',false,10485760,array['application/pdf','image/png','image/jpeg'])
on conflict (id) do nothing;

do $$ begin
  if exists (
    select 1 from storage.buckets
    where id='agency-verification'
      and (public or file_size_limit<>10485760
        or allowed_mime_types is distinct from array['application/pdf','image/png','image/jpeg']::text[])
  ) then
    raise exception 'preview_agency_bucket_configuration_conflict';
  end if;
end $$;

create or replace function public.preview_admin_agency_storage_allowed(
  p_object_name text,
  p_permission text
) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare
  v_folder text;
  v_agency_id uuid;
begin
  if auth.uid() is null or p_permission not in ('agency.documents.read','agency.documents.write','agency.documents.cleanup') then
    return false;
  end if;
  if p_object_name is null
     or p_object_name !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]*$'
     or p_object_name ~ '\.\.' then
    return false;
  end if;
  v_folder := (storage.foldername(p_object_name))[1];
  begin
    v_agency_id := v_folder::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  return agencies.has_secure_session()
    and (
      (p_permission='agency.documents.read' and (
        agencies.has_agency_permission(v_agency_id,'agency.documents.read')
        or admin.has_permission('agencies.documents.read')
      ))
      or (p_permission in ('agency.documents.write','agency.documents.cleanup') and (
        agencies.has_agency_permission(v_agency_id,'agency.documents.write')
        or admin.has_permission('agencies.documents.manage')
      ))
    )
    and (p_permission <> 'agency.documents.cleanup' or not exists (
      select 1 from agencies.agency_documents d where d.object_path=p_object_name
    ))
    and exists (
      select 1 from agencies.agencies a
      where a.id=v_agency_id and a.account_status='active'
    );
end $$;

revoke all on function public.preview_admin_agency_storage_allowed(text,text) from public,anon,authenticated,service_role;
grant execute on function public.preview_admin_agency_storage_allowed(text,text) to authenticated;

create policy agency_verification_objects_upload
on storage.objects for insert to authenticated
with check (
  bucket_id='agency-verification'
  and public.preview_admin_agency_storage_allowed(name,'agency.documents.write')
);
create policy agency_verification_objects_read
on storage.objects for select to authenticated
using (
  bucket_id='agency-verification'
  and public.preview_admin_agency_storage_allowed(name,'agency.documents.read')
);
create policy agency_verification_objects_delete
on storage.objects for delete to authenticated
using (
  bucket_id='agency-verification'
  and public.preview_admin_agency_storage_allowed(name,'agency.documents.cleanup')
  and (owner=auth.uid() or owner_id=auth.uid()::text)
);

notify pgrst, 'reload schema';
