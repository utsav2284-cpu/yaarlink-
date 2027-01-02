# Production admin database installation

- Project: `dqhxgwzjwzvpqiilteld` (Yaarlink).
- Migration: `production_admin_marketplace_setup`, version `20261106063943`.
- Applied SQL source: `0001_admin_marketplace.sql` at commit `33eed37b9f878439e86b82e75bc1a6020524bca0`, SHA-256 `b04caee024269192e062d57838bd6214a5dae671b32edf3001eae146ebb60cc5`.
- The loader verifies the committed source digest before executing it transactionally. It creates the `http` extension in a dedicated `yl_migration_transport` schema with no schema usage for `anon`, `authenticated`, or `service_role`; the extension is not intended as an application API.
- Post-install checks: owner unclaimed; no admin profiles or invitations; admin/audit tables have RLS; public review/claim RPCs deny anonymous execution. The anonymous boolean-only setup-status RPC returned true over Supabase REST with a publishable key.
- Local PostgreSQL replay and rollback-only hosted synthetic replay passed. Neither proves production email delivery, a real owner claim, PostgREST review calls, public application eligibility through the app, or browser operation.
- The current Production website has not been deployed from this branch. Production Auth invite delivery, exact redirect configuration, operator dry-run, owner public-key fingerprint verification, and first-owner invitation remain outstanding. Production Auth currently needs an independently verified invite-only policy and email delivery path; existing website Resend environment settings do not establish Supabase Auth SMTP.


## Production Agency Management candidate (2027-01-02)

- Candidate file: `0004_agency_management.sql`.
- Target project: `dqhxgwzjwzvpqiilteld` (Production). It is not applied.
- The migration ports the tested Preview agency model to the existing Production `public.brands`, `public.creators`, and `public.campaigns` tables through foreign keys; it does not copy or mutate marketplace records.
- Browser access is through narrow `public.production_admin_agency_*` wrappers. Agency tables remain outside direct PostgREST access with RLS enabled and direct API-role privileges revoked.
- Verification evidence uses a private Storage bucket with membership- and AAL2-gated upload/read policies.
- Required before deployment: isolated Production-shaped replay, SQL/RLS and Storage-policy review, Supabase security advisor checks, postflight verification, and a separate explicit Production deployment approval.
- No Production DDL, data writes, bucket creation, or deployment was performed while preparing this candidate.

- Platform-admin permission checks continue to use Production's `admin.session_is_current()` revocation registry. Agency membership checks follow the isolated module's current AAL2/TOTP Auth-session contract and recheck active tenant membership/status on each RPC.


- Agency invite delivery now generates a random one-time token, stores only its SHA-256 digest, and sends the raw token in a URL fragment through the existing Resend transport. Acceptance requires the invited address to belong to an existing confirmed Admin Auth account and a fresh AAL2/TOTP session; public Admin registration is not enabled.
- The Agency Management UI now uploads PDF/PNG/JPEG evidence directly to the private 10 MB bucket, registers metadata, creates 60-second signed access URLs, and can remove only a just-uploaded unregistered object after a failed metadata write. Registered evidence is not deletable through the cleanup policy.
- Preview project `qwngmsedyepghskoagaj`: migrations `20270102000006_admin_preview_agency_storage` and `20270102000007_admin_preview_agency_storage_private_helper` were applied on 2027-01-02. Read-only postflight confirmed a private 10 MB PDF/PNG/JPEG bucket, all three Storage policies, the helper in non-exposed `agencies` schema, authenticated-only execution, and no remaining public Storage helper RPC.
- The Production `0004_agency_management.sql` file remains a candidate only and has not been applied. No Production schema, records, Storage, or deployments were changed.
- Invitation link origin defaults safely to the Vercel deployment hostname for Preview and local development; Production uses its explicitly configured `APP_URL`.

- The Storage authorization predicate lives in the non-exposed `agencies` schema; only authenticated Storage requests receive schema usage and execute permission. This avoids adding a separate public RPC endpoint for a Storage policy helper.
