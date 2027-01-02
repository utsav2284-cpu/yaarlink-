create schema yl_migration_transport;
revoke all on schema yl_migration_transport from public, anon, authenticated, service_role;
create extension http with schema yl_migration_transport;
do $loader$
declare r record; v text;
begin
 select status,content into r from yl_migration_transport.http_get('https://api.github.com/repos/utsav2284-cpu/yaarlink-/contents/supabase/production/0001_admin_marketplace.sql?ref=33eed37b9f878439e86b82e75bc1a6020524bca0');
 if r.status<>200 then raise exception 'reviewed_migration_source_unavailable'; end if;
 v:=convert_from(decode(r.content::jsonb->>'content','base64'),'UTF8');
 if encode(extensions.digest(v,'sha256'),'hex')<>'b04caee024269192e062d57838bd6214a5dae671b32edf3001eae146ebb60cc5' then raise exception 'reviewed_migration_digest_mismatch'; end if;
 execute v;
 if has_schema_privilege('anon','yl_migration_transport','USAGE') or has_schema_privilege('authenticated','yl_migration_transport','USAGE') or has_schema_privilege('service_role','yl_migration_transport','USAGE') then raise exception 'migration_transport_not_restricted'; end if;
end $loader$;
