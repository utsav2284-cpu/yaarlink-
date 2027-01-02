import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { PREVIEW_MIGRATION_FILES } from '../scripts/preview-migration-sequence.mjs';

// Offline synthetic PostgreSQL replay. The Auth catalog is only a minimal
// test double; no hosted Auth, PostgREST, browser, or business data is used.
test('clean Preview migration replay creates the complete fail-closed admin runtime', async () => {
  const db = new PGlite({ extensions: { pgcrypto, citext } });
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role; create role authenticator;
      create schema extensions; create extension pgcrypto with schema extensions; create extension citext with schema public;
      create schema auth;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,encrypted_password text);
      create table auth.identities(user_id uuid,provider text,identity_data jsonb);
      create table auth.mfa_factors(id uuid primary key,user_id uuid,factor_type text,status text,created_at timestamptz,updated_at timestamptz,secret text,phone text,web_authn_credential jsonb);
      create table auth.sessions(id uuid primary key,user_id uuid);
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
      grant usage on schema auth to authenticated,anon;
      grant execute on function auth.jwt(),auth.uid() to authenticated,anon;
    `);
    for (const file of PREVIEW_MIGRATION_FILES) {
      // Reproduce the legacy column-level grants found in the Preview catalog
      // immediately before the final reconciliation migration.
      if (file.endsWith('20270101044832_202612240005_admin_preview_restore_security_runtime.sql')) {
        await db.exec(`
          grant select, insert, update (key, value, updated_at, updated_by) on ops.ops_site_config to authenticated;
          grant select (display_name, contact_email) on preview.preview_creators to authenticated;
          create function admin.preview_sample_marketplace_queue(p_kind text) returns jsonb language sql as $$ select '{}'::jsonb $$;
          create function admin.guard_marketplace_review_target(p_kind text, p_id uuid, p_action text) returns void language sql as $$ select $$;
          grant execute on function admin.preview_sample_marketplace_queue(text), admin.guard_marketplace_review_target(text,uuid,text) to authenticated;
        `);
      }
      const sql = await readFile(file, 'utf8');
      await db.exec(sql);
      if (file.endsWith('20270101044832_202612240005_admin_preview_restore_security_runtime.sql') || file.endsWith('20270101051117_202612240006_admin_preview_postgrest_reconciliation.sql')) {
        await db.exec(sql); // Forward reconciliation is safe to retry.
      }
    }

    const objects = await db.query(`select
      to_regprocedure('admin.has_permission(text)') is not null as permission_rpc,
      to_regprocedure('admin.register_my_session()') is not null as register_rpc,
      to_regprocedure('admin.admin_directory()') is not null as directory_rpc,
      to_regprocedure('admin.admin_security_overview()') is not null as security_rpc,
      to_regprocedure('admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer)') is not null as audit_rpc,
      to_regprocedure('admin.admin_set_role(uuid,text,text,text)') is not null as role_rpc,
      to_regprocedure('admin.marketplace_review_queue(text)') is not null as queue_rpc,
      to_regprocedure('admin.marketplace_review_decision(text,uuid,text,text)') is not null as decision_rpc,
      to_regprocedure('preview.review_creator(uuid,text,text)') is not null as creator_review,
      to_regprocedure('preview.review_campaign(uuid,text,text)') is not null as campaign_review`);
    assert.ok(Object.values(objects.rows[0]).every(Boolean), JSON.stringify(objects.rows[0]));

    const helper = await db.query(`select pg_get_functiondef('admin.has_permission(text)'::regprocedure) as definition`);
    assert.match(helper.rows[0].definition, /admin\.is_active_admin\(\)/);
    assert.match(helper.rows[0].definition, /admin\.has_aal2\(\)/);
    assert.match(helper.rows[0].definition, /admin\.session_is_current\(\)/);
    assert.match(helper.rows[0].definition, /admin\.has_verified_totp_factor\(\)/);
    assert.doesNotMatch(helper.rows[0].definition, /return false; end \$\$/);

    const acl = await db.query(`select
      has_function_privilege('authenticated','admin.has_permission(text)','execute') as permission_allowed,
      has_function_privilege('authenticated','admin.admin_directory()','execute') as directory_allowed,
      has_function_privilege('authenticated','admin.admin_security_overview()','execute') as security_overview_allowed,
      has_function_privilege('authenticated','admin.admin_audit_search(text,text,timestamptz,timestamptz,integer,integer)','execute') as audit_search_allowed,
      has_function_privilege('authenticated','admin.admin_set_role(uuid,text,text,text)','execute') as role_change_allowed,
      has_function_privilege('authenticated','admin.marketplace_review_queue(text)','execute') as marketplace_queue_allowed,
      has_function_privilege('authenticated','admin.marketplace_review_decision(text,uuid,text,text)','execute') as marketplace_decision_allowed,
      has_function_privilege('authenticated','admin.register_my_session()','execute') as register_session_allowed,
      has_function_privilege('authenticated','admin.validate_first_owner_invitation(text)','execute') as validate_invitation_allowed,
      has_function_privilege('authenticated','admin.claim_invited_first_owner(text,text)','execute') as claim_owner_allowed,
      has_function_privilege('authenticated','admin.current_admin_id()','execute') as internal_helper_allowed,
      has_function_privilege('authenticated','admin.has_step_up(text,text)','execute') as step_up_helper_allowed,
      has_function_privilege('authenticated','admin.admin_revoke_session(uuid,text)','execute') as revoke_allowed,
      has_function_privilege('authenticated','admin.generate_my_recovery_codes()','execute') as recovery_codes_allowed,
      has_table_privilege('authenticated','ops.ops_site_config','select,insert,update,delete') as ops_write_allowed,
      has_table_privilege('authenticated','preview.preview_creators','select') as creator_select_allowed,
      has_table_privilege('authenticated','preview.preview_creators','insert,update,delete') as creator_write_allowed,
      has_table_privilege('authenticated','admin.admin_profiles','select') as profile_select_allowed,
      has_table_privilege('authenticated','security.security_events','select') as security_select_allowed,
      has_function_privilege('authenticated','preview.review_creator(uuid,text,text)','execute') as sample_review_allowed,
      coalesce(has_function_privilege('authenticated','admin.preview_sample_marketplace_queue(text)','execute'), false) as sample_queue_allowed,
      coalesce(has_function_privilege('authenticated','admin.guard_marketplace_review_target(text,uuid,text)','execute'), false) as sample_guard_allowed,
      has_schema_privilege('authenticated','admin','usage') as admin_schema_allowed,
      has_schema_privilege('authenticated','preview','usage') as preview_schema_allowed,
      has_schema_privilege('authenticated','audit','usage') as audit_schema_allowed,
      (select count(*)::int from information_schema.column_privileges
        where grantee = 'authenticated' and table_schema in ('preview','ops')) as residual_authenticated_columns`);
    assert.deepEqual(acl.rows[0], {
      permission_allowed: true,
      directory_allowed: true,
      security_overview_allowed: true,
      audit_search_allowed: true,
      role_change_allowed: true,
      marketplace_queue_allowed: true,
      marketplace_decision_allowed: true,
      register_session_allowed: true,
      validate_invitation_allowed: true,
      claim_owner_allowed: true,
      internal_helper_allowed: false,
      step_up_helper_allowed: false,
      revoke_allowed: false,
      recovery_codes_allowed: false,
      ops_write_allowed: false,
      creator_select_allowed: false,
      creator_write_allowed: false,
      profile_select_allowed: false,
      security_select_allowed: false,
      sample_review_allowed: false,
      sample_queue_allowed: false,
      sample_guard_allowed: false,
      admin_schema_allowed: true,
      preview_schema_allowed: false,
      audit_schema_allowed: false,
      residual_authenticated_columns: 0,
    });

    const postgrest = await db.query(`select rolconfig from pg_roles where rolname = 'authenticator'`);
    assert.ok(postgrest.rows[0].rolconfig.includes('pgrst.db_schemas=public, graphql_public, admin'), JSON.stringify(postgrest.rows[0]));
    assert.ok(!postgrest.rows[0].rolconfig.some((setting) => setting.includes('pgrst.db_schemas') && setting.includes('preview')), JSON.stringify(postgrest.rows[0]));

    const rls = await db.query(`select count(*)::int as count from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname in ('admin','audit','security') and c.relkind='r' and c.relname in
      ('admin_mfa_status','admin_recovery_codes','admin_session_registry','admin_step_up_events','account_recovery_events','audit_log','audit_chain_head','login_attempts','security_events','security_alerts') and c.relrowsecurity`);
    assert.equal(rls.rows[0].count, 10);

    const records = await db.query(`select
      (select count(*)::int from auth.users) as auth_users,
      (select count(*)::int from auth.mfa_factors) as mfa_factors,
      (select count(*)::int from admin.admin_profiles) as admin_profiles,
      (select count(*)::int from admin.admin_session_registry) as sessions,
      (select count(*)::int from security.security_events) as security_events,
      (select count(*)::int from security.security_alerts) as security_alerts,
      (select count(*)::int from preview.preview_creators) as creators,
      (select count(*)::int from preview.preview_campaigns) as campaigns`);
    assert.deepEqual(records.rows[0], {
      auth_users: 0, mfa_factors: 0, admin_profiles: 0, sessions: 0,
      security_events: 0, security_alerts: 0, creators: 0, campaigns: 0,
    });
  } finally {
    await db.close();
  }
});

test('PostgREST reconciliation refuses a Production-like marketplace schema', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create schema preview;
      create table preview.preview_creators(id integer);
      create table preview.preview_campaigns(id integer);
      create table public.creators(id integer);
    `);
    const sql = await readFile('supabase/preview/supabase/migrations/20270101051117_202612240006_admin_preview_postgrest_reconciliation.sql', 'utf8');
    await assert.rejects(db.exec(sql), /production_marketplace_schema_detected/);
  } finally {
    await db.close();
  }
});
