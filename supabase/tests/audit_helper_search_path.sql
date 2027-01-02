-- Verify audit._enc keeps its output contract with a pinned empty search_path.
-- This is a read-only regression test; it writes no audit records.
DO $$
DECLARE
  v_config text[];
  v_is_security_definer boolean;
BEGIN
  SELECT p.proconfig, p.prosecdef
    INTO v_config, v_is_security_definer
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'audit'
    AND p.proname = '_enc'
    AND pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_value bytea';

  IF v_config IS NULL OR NOT (v_config @> ARRAY['search_path=""']::text[]) THEN
    RAISE EXCEPTION 'audit._enc must pin search_path to an empty path';
  END IF;

  IF v_is_security_definer THEN
    RAISE EXCEPTION 'audit._enc must remain SECURITY INVOKER';
  END IF;

  IF audit._enc(NULL::bytea) IS DISTINCT FROM decode('ffffffffffffffff', 'hex') THEN
    RAISE EXCEPTION 'audit._enc NULL encoding changed';
  END IF;

  IF audit._enc(''::bytea) IS DISTINCT FROM pg_catalog.int8send(0::bigint) THEN
    RAISE EXCEPTION 'audit._enc empty-byte encoding changed';
  END IF;

  IF audit._enc(convert_to('YaarLink', 'UTF8')) IS DISTINCT FROM
     (pg_catalog.int8send(8::bigint) || convert_to('YaarLink', 'UTF8')) THEN
    RAISE EXCEPTION 'audit._enc byte-string encoding changed';
  END IF;
END
$$;
