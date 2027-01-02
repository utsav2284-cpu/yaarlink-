# Production admin database installation (initial November 2026 setup snapshot)

- Project: `dqhxgwzjwzvpqiilteld` (Yaarlink).
- Migration: `production_admin_marketplace_setup`, version `20261106063943`.
- Applied SQL source: `0001_admin_marketplace.sql` at commit `33eed37b9f878439e86b82e75bc1a6020524bca0`, SHA-256 `b04caee024269192e062d57838bd6214a5dae671b32edf3001eae146ebb60cc5`.
- The loader verifies the committed source digest before executing it transactionally. It creates the `http` extension in a dedicated `yl_migration_transport` schema with no schema usage for `anon`, `authenticated`, or `service_role`; the extension is not intended as an application API.
- Initial-install snapshot only: at that point the owner was unclaimed, no admin profiles or invitations existed, admin/audit tables had RLS, public review/claim RPCs denied anonymous execution, and the anonymous boolean-only setup-status RPC returned true over Supabase REST with a publishable key. This is not a statement of the current owner-claim status.
- Local PostgreSQL replay and rollback-only hosted synthetic replay passed. Neither proves production email delivery, a real owner claim, PostgREST review calls, public application eligibility through the app, or browser operation.
- Historical note from the initial setup snapshot: the Production website had not yet been deployed from that branch, and Production Auth invite delivery, redirect configuration, operator dry-run, owner public-key fingerprint verification, and first-owner invitation were outstanding. Treat those as original rollout checks, not a current operational status.


## Production Agency Management rollout (2027-01-02)

- Source file: `0004_agency_management.sql`.
- Target project: `dqhxgwzjwzvpqiilteld` (Production). The migration was applied as version `20270102072547` (`production_agency_management_0004`), as confirmed by Production's live migration history.
- The migration ports the tested Preview agency model to the existing Production `public.brands`, `public.creators`, and `public.campaigns` tables through foreign keys; it does not copy or mutate marketplace records.
- Browser access is through narrow `public.production_admin_agency_*` wrappers. Agency tables remain outside direct PostgREST access with RLS enabled and direct API-role privileges revoked.
- Verification evidence uses a private Storage bucket with membership- and AAL2-gated upload/read policies.
- The isolated replay, SQL/RLS and Storage-policy review, Supabase security advisor checks, postflight verification, and separate explicit Production deployment approval were the pre-deployment gates. The Production rollout subsequently occurred and is recorded in the live migration history.

- Platform-admin permission checks continue to use Production's `admin.session_is_current()` revocation registry. Agency membership checks follow the isolated module's current AAL2/TOTP Auth-session contract and recheck active tenant membership/status on each RPC.


- Agency invite delivery now generates a random one-time token, stores only its SHA-256 digest, and sends the raw token in a URL fragment through the existing Resend transport. Acceptance requires the invited address to belong to an existing confirmed Admin Auth account and a fresh AAL2/TOTP session; public Admin registration is not enabled.
- The Agency Management UI now uploads PDF/PNG/JPEG evidence directly to the private 10 MB bucket, registers metadata, creates 60-second signed access URLs, and can remove only a just-uploaded unregistered object after a failed metadata write. Registered evidence is not deletable through the cleanup policy.
- Preview project `qwngmsedyepghskoagaj`: migrations `20270102000006_admin_preview_agency_storage` and `20270102000007_admin_preview_agency_storage_private_helper` were applied on 2027-01-02. Read-only postflight confirmed a private 10 MB PDF/PNG/JPEG bucket, all three Storage policies, the helper in non-exposed `agencies` schema, authenticated-only execution, and no remaining public Storage helper RPC.
- The earlier candidate-only description is superseded: Production `0004_agency_management.sql` was applied under migration version `20270102072547`. The rollout added the Agency Management schema/storage backend; it did not seed agency business records.
- Invitation link origin defaults safely to the Vercel deployment hostname for Preview and local development; Production uses its explicitly configured `APP_URL`.

- The Storage authorization predicate lives in the non-exposed `agencies` schema; only authenticated Storage requests receive schema usage and execute permission. This avoids adding a separate public RPC endpoint for a Storage policy helper.


## Migration-history reconciliation (verified 2027-01-02)

The earlier Agency Management candidate wording above is superseded by the live Production migration history. Read-only inspection of `dqhxgwzjwzvpqiilteld` confirmed these records are applied:

- `20270102072547 production_agency_management_0004`
- `20270102081010 production_agency_session_null_not_after`
- `20270102143909 production_application_creator_trigger_search_path_0005`

The Production migration stream is restored under `supabase/migrations/` from SQL statements stored in Production's own `supabase_migrations.schema_migrations` table. The separate 37-entry Preview history is stored under `supabase/preview/supabase/migrations/`; Preview-only SQL is not part of the Production stream.

The two historical Production role-credential steps were sanitized for source control: no actual database password is present in the restored files. The role is created as `NOLOGIN` until the operator configures its login credential through a secret-managed process. This source-history repair does not change either hosted database; all 22 Production and 37 Preview migration records were read only.
