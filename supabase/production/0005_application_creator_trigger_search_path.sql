-- Production migration 0005: pin the application creator lookup trigger.
-- This keeps the existing SECURITY INVOKER body and trigger binding intact.
-- All relation references in the current function body are schema-qualified.
DO $guard$
DECLARE
  v_function oid := pg_catalog.to_regprocedure('public.set_application_creator_id()');
  v_definition text;
BEGIN
  IF v_function IS NULL THEN
    RAISE EXCEPTION 'application_creator_trigger_function_missing';
  END IF;

  IF (SELECT p.prorettype FROM pg_catalog.pg_proc p WHERE p.oid = v_function)
       <> 'trigger'::regtype THEN
    RAISE EXCEPTION 'application_creator_function_return_type_mismatch';
  END IF;

  IF (SELECT p.prosecdef FROM pg_catalog.pg_proc p WHERE p.oid = v_function) THEN
    RAISE EXCEPTION 'application_creator_function_must_remain_security_invoker';
  END IF;

  v_definition := pg_catalog.lower(pg_catalog.pg_get_functiondef(v_function));
  IF v_definition NOT LIKE '%from public.creators%'
     OR v_definition NOT LIKE '%where c.user_id = new.user_id%' THEN
    RAISE EXCEPTION 'application_creator_function_body_drifted';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_trigger t
    WHERE t.tgfoid = v_function
      AND t.tgrelid = 'public.applications'::regclass
      AND NOT t.tgisinternal
      AND t.tgenabled <> 'D'
  ) THEN
    RAISE EXCEPTION 'application_creator_trigger_missing_or_disabled';
  END IF;
END;
$guard$;

-- ALTER FUNCTION changes only the function-level configuration. The body,
-- owner, SECURITY INVOKER mode, trigger binding, and execute ACL are preserved.
ALTER FUNCTION public.set_application_creator_id() SET search_path = '';

DO $verify$
DECLARE
  v_function oid := pg_catalog.to_regprocedure('public.set_application_creator_id()');
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc p
    WHERE p.oid = v_function
      AND p.proconfig @> ARRAY['search_path=""']::text[]
      AND NOT p.prosecdef
  ) THEN
    RAISE EXCEPTION 'application_creator_function_search_path_verification_failed';
  END IF;
END;
$verify$;
