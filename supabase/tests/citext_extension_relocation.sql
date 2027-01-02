-- Verify citext relocation preserves existing column types, indexes and operators.
DO $$
DECLARE
  v_schema text;
  v_column_count integer;
  v_valid_index_count integer;
BEGIN
  SELECT n.nspname INTO v_schema
  FROM pg_catalog.pg_extension e
  JOIN pg_catalog.pg_namespace n ON n.oid = e.extnamespace
  WHERE e.extname = 'citext';

  IF v_schema IS DISTINCT FROM 'extensions' THEN
    RAISE EXCEPTION 'citext extension must be installed in extensions';
  END IF;

  IF to_regtype('citext') IS DISTINCT FROM to_regtype('extensions.citext') THEN
    RAISE EXCEPTION 'unqualified citext must resolve through the configured search_path';
  END IF;

  SELECT count(*) INTO v_column_count
  FROM information_schema.columns
  WHERE udt_schema = 'extensions'
    AND udt_name = 'citext';

  IF v_column_count <> 8 THEN
    RAISE EXCEPTION 'expected 8 existing citext columns, found %', v_column_count;
  END IF;

  SELECT count(*) INTO v_valid_index_count
  FROM pg_catalog.pg_index i
  JOIN pg_catalog.pg_class x ON x.oid = i.indexrelid
  WHERE x.relname IN (
    'admin_invitations_one_pending',
    'admin_profiles_email_snapshot_key',
    'preview_creators_handle_key',
    'preview_users_email_key',
    'login_attempts_email'
  )
  AND i.indisvalid;

  IF v_valid_index_count <> 5 THEN
    RAISE EXCEPTION 'expected all 5 citext-backed indexes to remain valid, found %', v_valid_index_count;
  END IF;

  IF NOT has_schema_privilege('anon', 'extensions', 'USAGE')
     OR NOT has_schema_privilege('authenticated', 'extensions', 'USAGE')
     OR NOT has_schema_privilege('service_role', 'extensions', 'USAGE') THEN
    RAISE EXCEPTION 'API roles require USAGE on extensions';
  END IF;

  IF ('YaarLink'::citext = 'yaarlink'::citext) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'citext case-insensitive equality changed';
  END IF;
END
$$;

-- Confirm the normal API role can still resolve the relocated type and operator.
SET LOCAL ROLE anon;
DO $$
BEGIN
  IF ('YaarLink'::citext = 'yaarlink'::citext) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'anon cannot use citext operators after relocation';
  END IF;
END
$$;
RESET ROLE;
