// Canonical ordered replay for the dedicated Preview admin schema.
// These files are repository migrations, not a hosted migration journal. The
// historical SQL records are copied into the active sequence where necessary;
// no synthetic business rows or hosted credentials are included.
export const PREVIEW_MIGRATION_FILES = [
  'supabase/migrations/202611050001_admin_preview_core.sql',
  'supabase/migrations/202611050002_admin_preview_security_audit_helpers.sql',
  'supabase/migrations/202611050003_admin_preview_views_bootstrap_modules.sql',
  'supabase/migrations/202611050004_admin_preview_review_workflows.sql',
  'supabase/migrations/202611050005_admin_preview_recovery_codes_rpc.sql',
  'supabase/migrations/202611050006_admin_preview_fix_bootstrap_saga_actor_fk.sql',
  'supabase/migrations/202611050007_admin_preview_fix_append_audit_digest_schema.sql',
  'supabase/migrations/202611050008_admin_preview_fix_recovery_codes_digest.sql',
  'supabase/migrations/202611060001_admin_preview_least_privilege.sql',
  'supabase/migrations/202611060002_admin_preview_register_session.sql',
  'supabase/migrations/202611060003_admin_preview_bootstrap_hardening.sql',
  'supabase/migrations/202611060004_admin_preview_creator_pending_by_default.sql',
  'supabase/migrations/202611060005_admin_preview_recovery_controls.sql',
  'supabase/migrations/202611060006_admin_preview_recovery_runtime.sql',
  'supabase/migrations/202611060007_admin_preview_recovery_runtime_monotonic.sql',
  'supabase/migrations/202611060008_admin_preview_recovery_fresh_totp.sql',
  'supabase/migrations/202611060009_admin_preview_bootstrap_preflight.sql',
  'supabase/migrations/202611060010_admin_preview_bootstrap_public_status.sql',
  'supabase/migrations/202611060011_admin_preview_marketplace_review.sql',
  'supabase/migrations/202612240001_admin_preview_module_rpc.sql',
  'supabase/migrations/202612240002_admin_preview_audit_redaction.sql',
  'supabase/migrations/202612240003_admin_preview_security_read_only.sql',
  'supabase/migrations/202612240004_admin_preview_directory_capabilities.sql',
  'supabase/migrations/20270101044832_admin_preview_restore_security_runtime.sql',
  'supabase/migrations/20270101051117_admin_preview_postgrest_reconciliation.sql',
];

// These candidates are for an explicitly disposable local database only. They
// are not part of the clean Preview migration replay or hosted deployment.
export const LOCAL_PREVIEW_CANDIDATE_FILES = [
  'supabase/candidates/preview_direct_google_owner.sql',
  'supabase/candidates/local_synthetic_guard.sql',
];
