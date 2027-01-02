-- Verifies least-privilege defaults for newly created public functions.
-- Runs in a transaction and leaves no probe function behind.
BEGIN;

CREATE FUNCTION public._test_public_function_default_acl()
RETURNS boolean
LANGUAGE sql
AS $$ SELECT true $$;

DO $$
DECLARE
  v_probe oid;
BEGIN
  SELECT p.oid INTO v_probe
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = '_test_public_function_default_acl';

  IF v_probe IS NULL THEN
    RAISE EXCEPTION 'default privilege probe function was not created';
  END IF;

  IF has_function_privilege('anon', v_probe, 'EXECUTE') THEN
    RAISE EXCEPTION 'new public functions must not be executable by anon by default';
  END IF;

  IF has_function_privilege('authenticated', v_probe, 'EXECUTE') THEN
    RAISE EXCEPTION 'new public functions must not be executable by authenticated by default';
  END IF;

  IF has_function_privilege('service_role', v_probe, 'EXECUTE') THEN
    RAISE EXCEPTION 'new public functions must not be executable by service_role by default';
  END IF;

  -- This is a deliberately narrow public bootstrap-status endpoint. Its
  -- existing object-level grants must survive default-privilege hardening.
  IF NOT has_function_privilege('anon', 'public.first_admin_setup_available()', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.first_admin_setup_available()', 'EXECUTE') THEN
    RAISE EXCEPTION 'explicit bootstrap-status grants were unexpectedly removed';
  END IF;

  -- Existing authenticated admin RPCs retain their explicit grants.
  IF NOT has_function_privilege('authenticated', 'admin.marketplace_review_queue(text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'existing authenticated admin RPC grant was unexpectedly removed';
  END IF;
END
$$;

ROLLBACK;
