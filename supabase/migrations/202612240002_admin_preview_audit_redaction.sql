-- Preview-only follow-up: keep sensitive audit fields out of the client RPC.
-- No tables, seed rows, credentials, or Production objects are created/changed.

do $$ begin
  if to_regclass('preview.preview_creators') is null or to_regclass('preview.preview_campaigns') is null then
    raise exception 'preview_only_schema_required';
  end if;
  if to_regclass('public.creators') is not null or to_regclass('public.campaigns') is not null or to_regclass('public.applications') is not null then
    raise exception 'production_marketplace_schema_detected';
  end if;
end $$;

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
    -- The API and direct RPC callers receive only privacy-safe metadata.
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

notify pgrst, 'reload schema';
