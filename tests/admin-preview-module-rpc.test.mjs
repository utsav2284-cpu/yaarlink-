import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = await readFile('supabase/preview/supabase/migrations/20261231162537_20261224_admin_preview_module_rpc.sql', 'utf8');
const auditRedactionMigration = await readFile('supabase/preview/supabase/migrations/20261231163117_20261224_admin_preview_audit_redaction.sql', 'utf8');
const securityReadOnlyMigration = await readFile('supabase/preview/supabase/migrations/20270101041103_20261224_admin_preview_security_read_only.sql', 'utf8');
const directoryCapabilitiesMigration = await readFile('supabase/preview/supabase/migrations/20270101042950_20261224_admin_preview_directory_capabilities.sql', 'utf8');
const actor = '11111111-1111-4111-8111-111111111111';
const target = '22222222-2222-4222-8222-222222222222';
const session = '33333333-3333-4333-8333-333333333333';
const otherSession = '44444444-4444-4111-8111-444444444444';

async function syntheticDatabase({ publicMarketplace = false, emptyDirectory = false } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema admin; create schema audit; create schema security; create schema preview;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    create table auth.mfa_factors(id uuid primary key, user_id uuid, factor_type text, status text, created_at timestamptz, updated_at timestamptz, secret text, phone text, web_authn_credential jsonb);
    create table preview.preview_creators(id uuid primary key);
    create table preview.preview_campaigns(id uuid primary key);
    ${publicMarketplace ? "create table public.creators(id uuid primary key);" : ''}
    create table admin.admin_profiles(auth_user_id uuid primary key, display_name text, status text, is_owner boolean, created_at timestamptz, last_login_at timestamptz);
    create table admin.admin_roles(key text primary key, name text, description text, is_system boolean);
    create table admin.admin_role_assignments(id uuid primary key default gen_random_uuid(), auth_user_id uuid, role_key text, granted_by uuid, granted_at timestamptz default now(), expires_at timestamptz, is_current boolean default true, revoked_at timestamptz, revoked_by uuid, revoke_reason text, reason text);
    create table admin.admin_invitations(id uuid primary key, email text, status text, intended_role_key text, expires_at timestamptz, accepted_at timestamptz, created_at timestamptz);
    create table admin.admin_mfa_status(auth_user_id uuid primary key, totp_verified_factor_count integer, has_verified_totp boolean, last_factor_verified_at timestamptz, last_synced_at timestamptz, enrollment_required boolean);
    create table admin.admin_session_registry(session_id uuid primary key, auth_user_id uuid, aal_at_issue text, created_at timestamptz, last_seen_at timestamptz, revoked_at timestamptz, revoke_reason text, revoked_by uuid);
    create table security.security_events(id uuid primary key, occurred_at timestamptz, event_type text, severity text, auth_user_id uuid, actor_auth_user_id uuid);
    create table security.security_alerts(id uuid primary key, created_at timestamptz, title text, severity text, status text, assigned_to uuid, resolved_at timestamptz);
    create table audit.audit_log(id bigint primary key, occurred_at timestamptz, actor_auth_user_id uuid, action text, resource_type text, resource_id text, outcome text, aal_at_action text, request_id uuid, reason text);
    create table audit.append_audit_calls(id bigserial primary key, actor uuid, action text, resource_type text, resource_id text, outcome text, after_state jsonb, before_state jsonb, reason text, metadata jsonb);
    create function audit.append_audit(p_actor uuid, p_action text, p_resource_type text, p_resource_id text, p_outcome text, p_after jsonb default null, p_before jsonb default null, p_reason text default null, p_metadata jsonb default '{}'::jsonb) returns bigint language plpgsql security definer set search_path='' as $$
    declare v_id bigint;
    begin
      insert into audit.append_audit_calls(actor, action, resource_type, resource_id, outcome, after_state, before_state, reason, metadata)
      values (p_actor, p_action, p_resource_type, p_resource_id, p_outcome, p_after, p_before, p_reason, p_metadata) returning id into v_id;
      return v_id;
    end $$;
    create function admin.has_permission(p_key text) returns boolean language sql stable as $$
      select p_key = current_setting('synthetic.permission', true)
    $$;
    create function admin.is_active_admin() returns boolean language sql stable as $$
      select exists (select 1 from admin.admin_profiles where auth_user_id = auth.uid() and status = 'active')
    $$;
    create function admin.session_is_current() returns boolean language sql stable as $$
      select exists (select 1 from admin.admin_session_registry where session_id = (auth.jwt()->>'session_id')::uuid and auth_user_id = auth.uid() and revoked_at is null)
    $$;
    grant usage on schema auth, admin, audit, security, preview to authenticated;
    grant execute on function auth.jwt(), auth.uid(), admin.has_permission(text), audit.append_audit(uuid,text,text,text,text,jsonb,jsonb,text,jsonb) to authenticated;
    insert into admin.admin_profiles values ('${actor}', 'Synthetic Owner', 'active', true, now(), now()), ('${target}', 'Synthetic Target', 'active', false, now(), now());
    insert into admin.admin_roles values ('super_admin', 'Super Admin', 'synthetic', true), ('admin', 'Admin', 'synthetic', true);
    insert into admin.admin_role_assignments(id, auth_user_id, role_key, granted_by, granted_at, is_current) values ('55555555-5555-4555-8555-555555555555', '${actor}', 'super_admin', '${actor}', now(), true);
    insert into admin.admin_session_registry(session_id, auth_user_id, aal_at_issue, created_at) values ('${otherSession}', '${actor}', 'aal2', now()), ('${session}', '${actor}', 'aal2', now());
    insert into admin.admin_mfa_status values ('${actor}', 1, true, now(), now(), false);
    insert into auth.mfa_factors(id, user_id, factor_type, status, created_at, updated_at, secret, phone, web_authn_credential) values
      ('99999999-9999-4999-8999-999999999999', '${actor}', 'totp', 'verified', now(), now(), 'canary-factor-secret', '+15550000000', '{\"canary\":\"webauthn-secret\"}'),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '${actor}', 'totp', 'unverified', now(), now(), 'canary-unverified-secret', null, null);
    insert into security.security_events values ('66666666-6666-4666-8666-666666666666', now(), 'synthetic.event', 'info', '${actor}', '${actor}');
    insert into security.security_alerts values ('77777777-7777-4777-8777-777777777777', now(), 'Synthetic alert', 'info', 'open', null, null);
    insert into audit.audit_log(id, occurred_at, actor_auth_user_id, action, resource_type, resource_id, outcome, aal_at_action, request_id, reason)
    values (1, now(), '${actor}', 'report.resolve', 'report', 'report-1', 'success', 'aal2', '88888888-8888-4888-8888-888888888888', 'sensitive synthetic reason');
  `);
  if (emptyDirectory) {
    await db.exec('delete from admin.admin_role_assignments; delete from admin.admin_profiles; delete from admin.admin_roles;');
  }
  await db.exec(`select set_config('request.jwt.claims', jsonb_build_object('sub', '${actor}', 'session_id', '${session}', 'aal', 'aal2')::text, false);`);
  return db;
}

async function allow(db, permission) {
  await db.exec(`select set_config('synthetic.permission', '${permission}', false);`);
}

test('Preview module RPC draft replays with synthetic auth, RBAC, audit, and capability data', async () => {
  const db = await syntheticDatabase();
  try {
    await db.exec(migration);
    await db.exec(auditRedactionMigration);
    await db.exec(securityReadOnlyMigration);
    await db.exec(directoryCapabilitiesMigration);
    await allow(db, 'admins.read');
    const directory = await db.query('select admin.admin_directory() as value');
    assert.equal(directory.rows[0].value.profiles.length, 2);
    assert.equal(directory.rows[0].value.profiles_supported, true);
    assert.equal(directory.rows[0].value.roles_supported, false);
    assert.equal(directory.rows[0].value.assignments_supported, false);
    assert.equal(directory.rows[0].value.invitations_supported, false);
    assert.equal(directory.rows[0].value.role_writes_supported, false);
    assert.deepEqual(directory.rows[0].value.roles, []);
    assert.deepEqual(directory.rows[0].value.assignments, []);

    await allow(db, 'roles.read');
    const roleDirectory = await db.query('select admin.admin_directory() as value');
    assert.equal(roleDirectory.rows[0].value.profiles_supported, false);
    assert.equal(roleDirectory.rows[0].value.roles_supported, true);
    assert.equal(roleDirectory.rows[0].value.assignments_supported, true);
    assert.deepEqual(roleDirectory.rows[0].value.profiles, []);
    assert.equal(roleDirectory.rows[0].value.roles.length, 2);
    assert.equal(roleDirectory.rows[0].value.assignments.length, 1);

    await allow(db, 'security.read');
    const security = await db.query('select admin.admin_security_overview() as value');
    assert.equal(security.rows[0].value.mfa.has_verified_totp, true);
    assert.equal(security.rows[0].value.mfa.totp_factor_count, 2);
    assert.equal(security.rows[0].value.mfa.totp_verified_factor_count, 1);
    assert.equal(security.rows[0].value.authentication.aal, 'aal2');
    assert.equal(security.rows[0].value.authentication.session_registered, true);
    assert.equal(security.rows[0].value.authentication.active_admin, true);
    assert.equal(security.rows[0].value.read_only, true);
    assert.equal(security.rows[0].value.session_revocation_supported, false);
    assert.equal(security.rows[0].value.sessions.length, 2);
    assert.equal(security.rows[0].value.events.length, 1);
    assert.doesNotMatch(JSON.stringify(security.rows[0].value), /canary|secret|phone|web_authn|recovery_code|access_token|refresh_token/);
    assert.equal((await db.query("select has_function_privilege('authenticated', 'admin.admin_revoke_session(uuid,text)', 'EXECUTE') as allowed")).rows[0].allowed, false);

    await allow(db, 'audit.read');
    const audit = await db.query("select admin.admin_audit_search(p_query => 'report', p_limit => 10, p_offset => 0) as value");
    assert.equal(audit.rows[0].value.total, 1);
    assert.equal(audit.rows[0].value.rows[0].action, 'report.resolve');
    assert.equal('reason' in audit.rows[0].value.rows[0], false);
    assert.equal('request_id' in audit.rows[0].value.rows[0], false);
    assert.equal('before' in audit.rows[0].value.rows[0], false);
    assert.equal('after' in audit.rows[0].value.rows[0], false);

    await allow(db, 'roles.manage');
    await db.query("select admin.admin_set_role('22222222-2222-4222-8222-222222222222', 'admin', 'grant', 'synthetic grant')");
    assert.equal((await db.query("select count(*)::int as n from admin.admin_role_assignments where auth_user_id='22222222-2222-4222-8222-222222222222' and role_key='admin' and is_current")).rows[0].n, 1);
    await assert.rejects(db.query("select admin.admin_set_role('22222222-2222-4222-8222-222222222222', 'admin', null, null)"), /invalid_action/);
    assert.equal((await db.query('select count(*)::int as n from audit.append_audit_calls')).rows[0].n, 1);

    await allow(db, 'security.manage');
    await db.query("select admin.admin_revoke_session('44444444-4444-4111-8111-444444444444', 'synthetic revoke')");
    assert.equal((await db.query("select revoked_at is not null as revoked from admin.admin_session_registry where session_id='44444444-4444-4111-8111-444444444444'")).rows[0].revoked, true);
    await assert.rejects(db.query("select admin.admin_revoke_session('33333333-3333-4333-8333-333333333333')"), /cannot_revoke_current_session|session_not_found_or_revoked/);
    assert.equal((await db.query('select count(*)::int as n from audit.append_audit_calls')).rows[0].n, 2);

    await allow(db, 'missing.permission');
    await assert.rejects(db.query('select admin.admin_directory()'), /not_authorized/);
    await assert.rejects(db.query('select admin.admin_set_role(null, null, null, null)'), /not_authorized/);
  } finally {
    await db.close();
  }
});

test('mediated marketplace RPCs never fall back to synthetic preview rows', async () => {
  const db = await syntheticDatabase();
  try {
    await db.exec(await readFile('supabase/preview/supabase/migrations/20261106055237_admin_preview_marketplace_review_bridge.sql', 'utf8'));
    await db.exec(`
      insert into preview.preview_creators(id) values ('11111111-1111-4111-8111-111111111111');
      insert into preview.preview_campaigns(id) values ('66666666-6666-4111-8111-111111111111');
    `);
    await allow(db, 'creators.review');
    await assert.rejects(db.query("select admin.marketplace_review_queue('creator')"), /marketplace_not_connected/);
    await allow(db, 'campaigns.review');
    await assert.rejects(db.query("select admin.marketplace_review_queue('campaign')"), /marketplace_not_connected/);
    await allow(db, 'creators.approve');
    await assert.rejects(
      db.query("select admin.marketplace_review_decision('creator', '11111111-1111-4111-8111-111111111111', 'approve', null)"),
      /marketplace_not_connected/,
    );
  } finally {
    await db.close();
  }
});

test('Preview module RPC draft refuses a public marketplace/Production schema', async () => {
  const db = await syntheticDatabase({ publicMarketplace: true });
  try {
    await assert.rejects(db.exec(migration), /production_marketplace_schema_detected/);
  } finally {
    await db.close();
  }
});

test('authorized empty directory sections remain empty while denied sections stay explicit', async () => {
  const db = await syntheticDatabase({ emptyDirectory: true });
  try {
    await db.exec(migration);
    await db.exec(directoryCapabilitiesMigration);
    await allow(db, 'admins.read');
    const profiles = await db.query('select admin.admin_directory() as value');
    assert.equal(profiles.rows[0].value.profiles_supported, true);
    assert.deepEqual(profiles.rows[0].value.profiles, []);
    assert.equal(profiles.rows[0].value.roles_supported, false);
    assert.deepEqual(profiles.rows[0].value.roles, []);

    await allow(db, 'roles.read');
    const roles = await db.query('select admin.admin_directory() as value');
    assert.equal(roles.rows[0].value.roles_supported, true);
    assert.equal(roles.rows[0].value.assignments_supported, true);
    assert.deepEqual(roles.rows[0].value.roles, []);
    assert.deepEqual(roles.rows[0].value.assignments, []);
  } finally {
    await db.close();
  }
});

test('directory capability migration also refuses a Production-like schema', async () => {
  const db = await syntheticDatabase({ publicMarketplace: true });
  try {
    await assert.rejects(db.exec(directoryCapabilitiesMigration), /production_marketplace_schema_detected/);
  } finally {
    await db.close();
  }
});
