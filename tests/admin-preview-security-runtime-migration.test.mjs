import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  "supabase/preview/supabase/migrations/20270101044832_202612240005_admin_preview_restore_security_runtime.sql",
  "utf8",
);
const postgrestMigration = await readFile(
  "supabase/preview/supabase/migrations/20270101051117_202612240006_admin_preview_postgrest_reconciliation.sql",
  "utf8",
);

test("Preview security runtime migration is explicitly guarded against Production", () => {
  assert.match(migration, /to_regclass\('preview\.preview_creators'\)/);
  assert.match(migration, /to_regclass\('preview\.preview_campaigns'\)/);
  assert.match(migration, /production_marketplace_schema_detected/);
  assert.match(migration, /dqhxgwzjwzvpqiilteld/);
});

test("migration asserts the real Admin runtime RPC contract before changing ACLs", () => {
  for (const signature of [
    "admin.has_permission(text)",
    "admin.register_my_session()",
    "admin.admin_directory()",
    "admin.admin_security_overview()",
    "admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer)",
    "admin.admin_set_role(uuid,text,text,text)",
    "admin.marketplace_review_queue(text)",
    "admin.marketplace_review_decision(text,uuid,text,text)",
    "audit.append_audit(uuid,text,text,text,text,jsonb,jsonb,text,jsonb)",
  ]) {
    assert.ok(migration.includes(signature), `missing runtime contract: ${signature}`);
  }
  assert.match(migration, /admin_preview_runtime_incomplete/);
});

test("migration keeps Security & MFA read-only and sensitive helpers private", () => {
  assert.match(migration, /revoke all on function admin\.admin_revoke_session\(uuid,text\) from public, anon, authenticated, service_role/i);
  assert.match(migration, /revoke all on function admin\.generate_my_recovery_codes\(\) from public, anon, authenticated, service_role/i);
  assert.match(migration, /revoke all on function admin\.has_aal2\(\) from public, anon, authenticated, service_role/i);
  assert.match(migration, /revoke all on function admin\.session_is_current\(\) from public, anon, authenticated, service_role/i);
  assert.match(migration, /grant execute on function admin\.has_permission\(text\) to authenticated/i);
  assert.match(migration, /grant execute on function audit\.append_audit[\s\S]*?to service_role/i);
});

test("migration preserves RLS and denies direct browser access to protected and synthetic tables", () => {
  for (const table of [
    "admin.admin_mfa_status",
    "admin.admin_recovery_codes",
    "admin.admin_session_registry",
    "admin.admin_step_up_events",
    "admin.account_recovery_events",
    "audit.audit_log",
    "security.security_events",
    "security.security_alerts",
  ]) {
    assert.match(migration, new RegExp(`alter table ${table.replaceAll(".", "\\.")} enable row level security`, "i"));
  }
  assert.match(migration, /revoke all on preview\.preview_creators, preview\.preview_campaigns[\s\S]*?from public, anon, authenticated/i);
  assert.match(migration, /admin\.preview_sample_marketplace_queue\(text\)[\s\S]*?revoke all/i);
  assert.match(migration, /notify pgrst, 'reload config'/i);
  assert.match(migration, /notify pgrst, 'reload schema'/i);
});

test("migration does not seed or mutate user, admin, marketplace, or agency records", () => {
  assert.doesNotMatch(migration, /\binsert\s+into\b|\bdelete\s+from\b|\bupdate\s+(?:admin|preview|security|audit)\./i);
  assert.doesNotMatch(migration, /create\s+table\s+(?:public\.)?(?:agencies|agency)/i);
});


test("PostgREST reconciliation exposes only the intended API schemas", () => {
  assert.match(postgrestMigration, /alter role authenticator set pgrst\.db_schemas='public, graphql_public, admin'/i);
  assert.match(postgrestMigration, /revoke usage on schema audit, security, ops, preview from public, anon, authenticated/i);
  assert.doesNotMatch(postgrestMigration, /pgrst\.db_schemas\s*=\s*'[^']*preview/i);
  assert.match(postgrestMigration, /notify pgrst, 'reload config'/i);
  assert.match(postgrestMigration, /notify pgrst, 'reload schema'/i);
});

test("PostgREST reconciliation preserves reviewed Admin and owner-bootstrap RPCs only", () => {
  for (const signature of [
    "admin.has_permission(text)",
    "admin.register_my_session()",
    "admin.admin_directory()",
    "admin.admin_security_overview()",
    "admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer)",
    "admin.admin_set_role(uuid,text,text,text)",
    "admin.marketplace_review_queue(text)",
    "admin.marketplace_review_decision(text,uuid,text,text)",
    "admin.validate_first_owner_invitation(text)",
    "admin.claim_invited_first_owner(text,text)",
  ]) {
    assert.ok(postgrestMigration.includes(signature), `missing reviewed API grant: ${signature}`);
  }
  assert.match(postgrestMigration, /revoke all privileges on all functions in schema admin, audit, security, ops, preview/i);
  assert.match(postgrestMigration, /grant execute on function audit\.append_audit[\s\S]*?to service_role/i);
  assert.match(postgrestMigration, /revoke all on function admin\.admin_revoke_session\(uuid,text\)[\s\S]*?from public, anon, authenticated, service_role/i);
});
