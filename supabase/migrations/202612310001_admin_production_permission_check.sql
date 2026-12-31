-- Production-only public RPC bridge for the private admin permission predicate.
-- This migration exposes only a boolean authorization result; it does not expose
-- the private admin schema or any admin tables.

do $$
begin
  if to_regclass('admin.admin_profiles') is null
     or to_regclass('admin.admin_role_assignments') is null
     or to_regprocedure('admin.has_permission(text)') is null
     or to_regclass('public.users') is null
     or to_regclass('public.creators') is null
     or to_regclass('public.campaigns') is null then
    raise exception 'production_admin_schema_required';
  end if;
end
$$;

create or replace function public.production_admin_has_permission(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null
    and p_key is not null
    and p_key <> ''
    and char_length(p_key) <= 100
    and admin.has_permission(p_key)
$function$;

-- The function is an intentionally narrow authenticated RPC. It returns only
-- true/false after admin.has_permission re-checks active admin, AAL2, current
-- session, verified TOTP, and the current role assignment.
revoke all on function public.production_admin_has_permission(text)
  from public, anon, authenticated, service_role;
grant execute on function public.production_admin_has_permission(text)
  to authenticated;

comment on function public.production_admin_has_permission(text) is
  'Narrow Production admin permission check; delegates to the private admin.has_permission predicate and returns only a boolean.';

notify pgrst, 'reload schema';
