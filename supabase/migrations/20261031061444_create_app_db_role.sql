-- Historical role credentials were removed from source control.
-- This migration creates yaarlink_app as NOLOGIN; configure LOGIN/password
-- through the operator's secret-managed bootstrap step after migrations.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'yaarlink_app') THEN
    CREATE ROLE yaarlink_app NOLOGIN;
  ELSE
    ALTER ROLE yaarlink_app NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO yaarlink_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO yaarlink_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO yaarlink_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO yaarlink_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO yaarlink_app;

DROP POLICY IF EXISTS yaarlink_app_all ON public.users;
CREATE POLICY yaarlink_app_all ON public.users FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS yaarlink_app_all ON public.creators;
CREATE POLICY yaarlink_app_all ON public.creators FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS yaarlink_app_all ON public.campaigns;
CREATE POLICY yaarlink_app_all ON public.campaigns FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS yaarlink_app_all ON public.applications;
CREATE POLICY yaarlink_app_all ON public.applications FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS yaarlink_app_all ON public.contacts;
CREATE POLICY yaarlink_app_all ON public.contacts FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS yaarlink_app_all ON public.settings;
CREATE POLICY yaarlink_app_all ON public.settings FOR ALL TO yaarlink_app USING (true) WITH CHECK (true);
