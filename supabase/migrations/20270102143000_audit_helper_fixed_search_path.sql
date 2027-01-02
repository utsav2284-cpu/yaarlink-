-- audit._enc only uses PostgreSQL built-ins and is called by audit.append_audit.
-- Pin its search path to an empty path to prevent name-resolution surprises.
-- This does not change the function body, return values, or execute privileges.
ALTER FUNCTION audit._enc(bytea) SET search_path = '';
