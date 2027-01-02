import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const productionDir = new URL('../supabase/migrations/', import.meta.url);
const previewDir = new URL('../supabase/preview/supabase/migrations/', import.meta.url);

const expectedProduction = [
  "20261031053615_create_yaarlink_tables.sql",
  "20261031061444_create_app_db_role.sql",
  "20261031062941_rotate_app_role_password.sql",
  "20261031080116_create_brands_and_backfill_role_profiles.sql",
  "20261031103012_canonicalize_enum_display_values.sql",
  "20261031110416_add_listing_review_verification_and_reports.sql",
  "20261031113407_add_admin_session_revocation_and_audit_logs.sql",
  "20261031120126_enforce_core_relationships_and_domains.sql",
  "20261031123817_add_pending_email_verified_signups.sql",
  "20261031134543_add_marketplace_lifecycle_and_notifications.sql",
  "20261031140715_add_notifications_app_rls_policy.sql",
  "20261031145205_add_account_recovery_tokens_and_user_sessions.sql",
  "20261031182927_h4_distributed_rate_limiting.sql",
  "20261031183002_h4_rate_limit_app_rls_policies.sql",
  "20261101145555_add_campaign_submission_idempotency.sql",
  "20261102144614_data_model_reporting.sql",
  "20261102144648_revoke_audit_events_delete_from_app.sql",
  "20261106063943_production_admin_marketplace_setup.sql",
  "20261231172018_admin_production_permission_check.sql",
  "20270102072547_production_agency_management_0004.sql",
  "20270102081010_production_agency_session_null_not_after.sql",
  "20270102143909_production_application_creator_trigger_search_path_0005.sql"
];
const expectedPreview = [
  "20261105193208_admin_preview_core_identity_rbac.sql",
  "20261105193227_admin_preview_security_audit_helpers.sql",
  "20261105193246_admin_preview_views_bootstrap_modules_seed.sql",
  "20261105195049_admin_preview_review_workflows.sql",
  "20261105195123_admin_preview_recovery_codes_rpc.sql",
  "20261105195921_admin_preview_fix_bootstrap_saga_actor_fk.sql",
  "20261105195948_admin_preview_fix_append_audit_digest_schema.sql",
  "20261105200100_admin_preview_fix_recovery_codes_digest.sql",
  "20261106035536_admin_preview_least_privilege_api.sql",
  "20261106035942_admin_preview_register_session.sql",
  "20261106040628_admin_preview_bootstrap_hardening.sql",
  "20261106041808_admin_preview_creator_pending_by_default.sql",
  "20261106043409_admin_preview_recovery_controls.sql",
  "20261106044055_admin_preview_recovery_runtime.sql",
  "20261106044157_admin_preview_recovery_runtime_monotonic.sql",
  "20261106045016_admin_preview_recovery_fresh_totp.sql",
  "20261106052026_admin_preview_bootstrap_preflight.sql",
  "20261106053038_admin_preview_bootstrap_public_status.sql",
  "20261106055237_admin_preview_marketplace_review_bridge.sql",
  "20261231162537_20261224_admin_preview_module_rpc.sql",
  "20261231163117_20261224_admin_preview_audit_redaction.sql",
  "20261231165527_admin_preview_sample_marketplace_queue.sql",
  "20270101041103_20261224_admin_preview_security_read_only.sql",
  "20270101042950_20261224_admin_preview_directory_capabilities.sql",
  "20270101044832_202612240005_admin_preview_restore_security_runtime.sql",
  "20270101051117_202612240006_admin_preview_postgrest_reconciliation.sql",
  "20270101060851_20270102000001_admin_preview_agency_schema.sql",
  "20270101060926_20270102000002_admin_preview_agency_read_rpc.sql",
  "20270101061003_20270102000003_admin_preview_agency_mutation_rpc.sql",
  "20270101061021_20270102000004_admin_preview_agency_relationship_rpc.sql",
  "20270101061037_20270102000005_admin_preview_agency_invitation_document_rpc.sql",
  "20270102065633_admin_preview_agency_storage.sql",
  "20270102065800_admin_preview_agency_storage_private_helper.sql",
  "20270102080753_agency_session_null_not_after.sql",
  "20270102141052_preview_public_function_default_privileges.sql",
  "20270102141317_audit_helper_fixed_search_path.sql",
  "20270102141704_relocate_citext_to_extensions.sql"
];

test('root Supabase migrations match the complete Production history only', async () => {
  const actual = (await readdir(fileURLToPath(productionDir))).filter(name => name.endsWith('.sql')).sort();
  assert.deepEqual(actual, expectedProduction);
});

test('nested Preview migration archive matches the isolated Preview history', async () => {
  const actual = (await readdir(fileURLToPath(previewDir))).filter(name => name.endsWith('.sql')).sort();
  assert.deepEqual(actual, expectedPreview);
});

test('Production migration history has no committed role password literals', async () => {
  const files = await Promise.all(expectedProduction.map(name => readFile(new URL(name, productionDir), 'utf8')));
  for (const sql of files) {
    assert.doesNotMatch(sql, /(?:CREATE|ALTER)\s+ROLE\s+yaarlink_app[^;]*PASSWORD\s+'[^']+'/i);
  }
  const createRole = await readFile(new URL('20261031061444_create_app_db_role.sql', productionDir), 'utf8');
  const rotateRole = await readFile(new URL('20261031062941_rotate_app_role_password.sql', productionDir), 'utf8');
  assert.match(createRole, /CREATE ROLE yaarlink_app NOLOGIN/i);
  assert.doesNotMatch(rotateRole, /PASSWORD\s+'[^']+'/i);
});

test('offline Preview replay archive excludes historical synthetic creator and campaign seed inserts', async () => {
  const seedMigrations = [
    '20261105193246_admin_preview_views_bootstrap_modules_seed.sql',
    '20261105195049_admin_preview_review_workflows.sql',
  ];
  for (const name of seedMigrations) {
    const sql = await readFile(new URL(name, previewDir), 'utf8');
    assert.doesNotMatch(
      sql,
      /insert\\s+into\\s+preview\\.(?:preview_creators|preview_brands|preview_users|preview_campaigns)\\b/i,
      name
    );
  }
});
