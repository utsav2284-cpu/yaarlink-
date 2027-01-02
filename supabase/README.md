# Supabase migration ownership

## Production

- Project: `dqhxgwzjwzvpqiilteld` (YaarLink).
- Active migration stream: `supabase/migrations/`.
- Each filename is `<version>_<name>.sql` and corresponds to Production's `supabase_migrations.schema_migrations` history.
- This is the only migration stream the Production GitHub integration should consume.

Do not place Preview-only SQL, sample queues, or test fixtures here. Do not delete, rename, or rewrite an already-applied migration. New schema changes must be added as new timestamped migrations and reviewed for Production impact before merging.

Two historical role-credential migrations were restored with credentials removed: `20261031061444_create_app_db_role.sql` creates `yaarlink_app` as `NOLOGIN`; `20261031062941_rotate_app_role_password.sql` is documentation-only. Configure the runtime role's LOGIN/password through the operator's secret-managed process. Never commit a database password.

## Preview

- Project: `qwngmsedyepghskoagaj`.
- Isolated history archive: `supabase/preview/supabase/migrations/`.
- This is not part of the root Production migration stream and must never be copied into `supabase/migrations/`.

The Preview archive preserves the separate Preview project's applied migration version/name set for audit and offline recovery. Two Preview SQL files (`20261105193246` and `20261105195049`) intentionally omit synthetic business-data seed inserts; see `supabase/preview/README.md`. It is not connected to Production. Any future Preview integration must use a separate working directory and project binding and must be tested independently.

## Verification

`tests/supabase-migration-history.test.mjs` asserts both directories match their applied versions and that Production source contains no committed role-password literal. This checks source-history consistency; it does not apply SQL to either hosted database.
