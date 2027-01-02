-- Preview first: newly created functions must opt into the Data API explicitly.
-- PostgreSQL grants EXECUTE to PUBLIC by default; Supabase also grants it to
-- anon, authenticated and service_role for functions created in public.
-- Remove those defaults for objects created by the postgres migration role.
-- Existing functions and their explicit grants are not changed.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;

-- Intentionally exposed RPCs must now include explicit GRANT statements.
NOTIFY pgrst, 'reload schema';
