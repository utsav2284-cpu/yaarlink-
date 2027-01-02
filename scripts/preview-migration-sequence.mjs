// Ordered subset used by the synthetic Preview admin-runtime replay.
// Full applied Preview history (including agency/storage rollout) is archived
// separately in supabase/preview/supabase/migrations. These SQL files are never
// part of the active Production migration stream.
export const PREVIEW_MIGRATION_FILES = [
  'supabase/preview/supabase/migrations/20261105193208_admin_preview_core_identity_rbac.sql',
  'supabase/preview/supabase/migrations/20261105193227_admin_preview_security_audit_helpers.sql',
  'supabase/preview/supabase/migrations/20261105193246_admin_preview_views_bootstrap_modules_seed.sql',
  'supabase/preview/supabase/migrations/20261105195049_admin_preview_review_workflows.sql',
  'supabase/preview/supabase/migrations/20261105195123_admin_preview_recovery_codes_rpc.sql',
  'supabase/preview/supabase/migrations/20261105195921_admin_preview_fix_bootstrap_saga_actor_fk.sql',
  'supabase/preview/supabase/migrations/20261105195948_admin_preview_fix_append_audit_digest_schema.sql',
  'supabase/preview/supabase/migrations/20261105200100_admin_preview_fix_recovery_codes_digest.sql',
  'supabase/preview/supabase/migrations/20261106035536_admin_preview_least_privilege_api.sql',
  'supabase/preview/supabase/migrations/20261106035942_admin_preview_register_session.sql',
  'supabase/preview/supabase/migrations/20261106040628_admin_preview_bootstrap_hardening.sql',
  'supabase/preview/supabase/migrations/20261106041808_admin_preview_creator_pending_by_default.sql',
  'supabase/preview/supabase/migrations/20261106043409_admin_preview_recovery_controls.sql',
  'supabase/preview/supabase/migrations/20261106044055_admin_preview_recovery_runtime.sql',
  'supabase/preview/supabase/migrations/20261106044157_admin_preview_recovery_runtime_monotonic.sql',
  'supabase/preview/supabase/migrations/20261106045016_admin_preview_recovery_fresh_totp.sql',
  'supabase/preview/supabase/migrations/20261106052026_admin_preview_bootstrap_preflight.sql',
  'supabase/preview/supabase/migrations/20261106053038_admin_preview_bootstrap_public_status.sql',
  'supabase/preview/supabase/migrations/20261106055237_admin_preview_marketplace_review_bridge.sql',
  'supabase/preview/supabase/migrations/20261231162537_20261224_admin_preview_module_rpc.sql',
  'supabase/preview/supabase/migrations/20261231163117_20261224_admin_preview_audit_redaction.sql',
  'supabase/preview/supabase/migrations/20270101041103_20261224_admin_preview_security_read_only.sql',
  'supabase/preview/supabase/migrations/20270101042950_20261224_admin_preview_directory_capabilities.sql',
  'supabase/preview/supabase/migrations/20270101044832_202612240005_admin_preview_restore_security_runtime.sql',
  'supabase/preview/supabase/migrations/20270101051117_202612240006_admin_preview_postgrest_reconciliation.sql',
];

// These candidates are for an explicitly disposable local database only. They
// are not part of the clean Preview migration replay or hosted deployment.
export const LOCAL_PREVIEW_CANDIDATE_FILES = [
  'supabase/candidates/preview_direct_google_owner.sql',
  'supabase/candidates/local_synthetic_guard.sql',
];
