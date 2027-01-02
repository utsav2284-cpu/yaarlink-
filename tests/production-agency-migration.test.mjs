import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import test from 'node:test';

const sql = await readFile(new URL('../supabase/production/0004_agency_management.sql', import.meta.url), 'utf8');
const actor = '11111111-1111-4111-8111-111111111111';
const actorSession = '22222222-2222-4222-8222-222222222222';

function splitSqlStatements(input) {
  const statements = [];
  let start = 0;
  let quote = null;
  let dollarTag = null;
  let lineComment = false;
  let blockComment = false;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const next = input[i + 1];

    if (lineComment) {
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === '*' && next === '/') {
        blockComment = false;
        i += 1;
      }
      continue;
    }
    if (dollarTag) {
      if (input.startsWith(dollarTag, i)) {
        i += dollarTag.length - 1;
        dollarTag = null;
      }
      continue;
    }
    if (quote === "'") {
      if (char === "'" && next === "'") {
        i += 1;
      } else if (char === "'") {
        quote = null;
      }
      continue;
    }
    if (quote === '"') {
      if (char === '"' && next === '"') {
        i += 1;
      } else if (char === '"') {
        quote = null;
      }
      continue;
    }

    if (char === '-' && next === '-') {
      lineComment = true;
      i += 1;
      continue;
    }
    if (char === '/' && next === '*') {
      blockComment = true;
      i += 1;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === '$') {
      const match = input.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (match) {
        dollarTag = match[0];
        i += dollarTag.length - 1;
        continue;
      }
    }
    if (char === ';') {
      const statement = input.slice(start, i + 1).trim();
      if (statement) statements.push({ statement, start });
      start = i + 1;
    }
  }

  const tail = input.slice(start).trim();
  if (tail) statements.push({ statement: tail, start });
  return statements;
}

test('Production agency migration is an explicit candidate and targets the Production marketplace schema', () => {
  assert.match(sql, /CANDIDATE ONLY\. Not deployed to Production/i);
  assert.match(sql, /to_regclass\('public\.brands'\)/);
  assert.match(sql, /to_regclass\('public\.creators'\)/);
  assert.match(sql, /to_regclass\('public\.campaigns'\)/);
  assert.match(sql, /agency_schema_already_installed/);
  assert.match(sql, /to_regnamespace\('agencies'\) is not null/i);
  assert.doesNotMatch(sql, /end \$;/);
  assert.doesNotMatch(sql, /app_preview\.|preview\.preview_creators|production_marketplace_schema_detected|preview_only_application_schema_required/i);
  assert.doesNotMatch(sql, /\b(?:insert\s+into|update|delete\s+from)\s+public\./i);
});

test('Production agency relationships reference existing public marketplace rows without copying them', () => {
  assert.match(sql, /brand_id uuid not null references public\.brands\(id\)/i);
  assert.match(sql, /creator_id uuid not null references public\.creators\(id\)/i);
  assert.match(sql, /campaign_id uuid not null references public\.campaigns\(id\)/i);
  for (const table of [
    'agencies', 'agency_roles', 'agency_permissions', 'agency_role_permissions',
    'agency_members', 'agency_invitations', 'agency_brand_relationships',
    'agency_creator_relationships', 'agency_campaign_relationships',
    'agency_campaign_team_members', 'agency_verification_reviews',
    'agency_documents', 'agency_settings', 'agency_activity',
    'agency_audit_chain', 'agency_audit_logs',
  ]) {
    assert.match(sql, new RegExp(`create table agencies\\.${table}\\b`, 'i'), `missing ${table}`);
  }
});

test('Production agency browser access is limited to narrow authenticated public wrappers', () => {
  for (const fn of [
    'production_admin_agency_session_authorized',
    'production_admin_agency_directory',
    'production_admin_agency_details',
    'production_admin_agency_mutate',
    'production_admin_agency_relationship_mutate',
    'production_admin_agency_accept_invitation',
    'production_admin_agency_register_document',
    'production_admin_agency_storage_allowed',
  ]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\b`, 'i'), `missing ${fn}`);
  }
  assert.match(sql, /revoke all on function public\.production_admin_agency_session_authorized[\s\S]*?from public,anon,authenticated,service_role/i);
  assert.match(sql, /grant execute on function public\.production_admin_agency_session_authorized[\s\S]*?to authenticated/i);
  assert.match(sql, /security definer set search_path=''/i);
  assert.match(sql, /admin\.has_permission\('agencies\.read'\)/i);
  assert.match(sql, /agencies\.has_secure_session\(\)/i);
  assert.match(sql, /production_auth_sessions_schema_required/);
  assert.match(sql, /from auth\.sessions s/i);
  assert.match(sql, /s\.not_after > now\(\)/i);
});

test('agency tenant tables are deny-by-default and verification evidence stays in private Storage', () => {
  assert.match(sql, /alter table %s enable row level security/i);
  assert.match(sql, /revoke all on all tables in schema agencies from public, anon, authenticated, service_role/i);
  assert.match(sql, /values \('agency-verification','agency-verification',false,10485760/i);
  assert.match(sql, /production_storage_rls_required/);
  assert.match(sql, /agency_storage_policy_already_exists/);
  assert.match(sql, /create policy agency_verification_objects_upload[\s\S]*?for insert to authenticated/i);
  assert.match(sql, /create policy agency_verification_objects_read[\s\S]*?for select to authenticated/i);
  assert.match(sql, /agency\.documents\.write/);
  assert.match(sql, /agency\.documents\.read/);
});

async function productionFixture() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema extensions;
    create extension pgcrypto with schema extensions;
    create schema auth;
    create schema admin;
    create schema audit;
    create schema storage;

    create table auth.users(
      id uuid primary key,
      email text not null,
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    create table auth.sessions(
      id uuid primary key,
      user_id uuid not null,
      aal text not null,
      not_after timestamptz not null
    );
    create table auth.mfa_factors(
      id uuid primary key,
      user_id uuid not null,
      factor_type text not null,
      status text not null
    );
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(auth.jwt()->>'sub','')::uuid
    $$;

    create table admin.admin_roles(
      key text primary key,
      name text not null,
      description text,
      is_system boolean not null default true,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create table admin.admin_permissions(
      key text primary key,
      description text,
      module text not null,
      is_sensitive boolean not null default false,
      created_at timestamptz not null default now()
    );
    create table admin.admin_profiles(
      auth_user_id uuid primary key,
      status text not null
    );
    create table admin.role_permissions(
      role_key text not null,
      permission_key text not null,
      granted_by uuid,
      created_at timestamptz not null default now(),
      primary key(role_key,permission_key)
    );
    create table admin.admin_role_assignments(
      id uuid primary key default gen_random_uuid(),
      auth_user_id uuid not null,
      role_key text not null,
      granted_by uuid,
      granted_at timestamptz not null default now(),
      expires_at timestamptz,
      is_current boolean not null default true,
      revoked_at timestamptz,
      revoked_by uuid,
      revoke_reason text,
      reason text
    );
    create table admin.admin_session_registry(
      session_id uuid primary key,
      auth_user_id uuid not null,
      aal_at_issue text,
      revoked_at timestamptz
    );
    create function admin.is_active_admin() returns boolean language sql stable as $
      select exists(select 1 from admin.admin_profiles where auth_user_id=auth.uid() and status='active')
    $$;
    create function admin.has_aal2() returns boolean language sql stable as $$
      select coalesce(auth.jwt()->>'aal','aal1')='aal2'
    $$;
    create function admin.session_is_current() returns boolean language sql stable as $
      select exists(
        select 1 from admin.admin_session_registry s
        where s.session_id=(auth.jwt()->>'session_id')::uuid
          and s.auth_user_id=auth.uid() and s.revoked_at is null
      )
    $;
    create function admin.has_verified_totp_factor() returns boolean language sql stable as $$
      select exists(select 1 from auth.mfa_factors where user_id=auth.uid() and factor_type='totp' and status='verified')
    $$;
    create function admin.has_permission(p_key text) returns boolean language sql stable as $$
      select admin.is_active_admin() and admin.has_aal2() and admin.session_is_current()
        and admin.has_verified_totp_factor()
        and exists(
          select 1 from admin.admin_role_assignments a
          join admin.role_permissions rp on rp.role_key=a.role_key
          where a.auth_user_id=auth.uid() and a.is_current
            and (a.expires_at is null or a.expires_at>now())
            and rp.permission_key=p_key
        )
    $$;

    create table public.brands(id uuid primary key,user_id uuid,name text not null,status text not null);
    create table public.creators(id uuid primary key,user_id uuid,name text not null,status text not null);
    create table public.campaigns(
      id uuid primary key,owner_id uuid,brand_id uuid,title text not null,
      business_name text not null,status text not null
    );
    create table public.applications(id uuid primary key);

    create table storage.buckets(
      id text primary key,name text not null,public boolean not null default false,
      file_size_limit bigint,allowed_mime_types text[]
    );
    create table storage.objects(bucket_id text,name text,owner uuid,owner_id text);
    alter table storage.objects enable row level security;
    create function storage.foldername(p_name text) returns text[] language sql immutable as $$
      select case when position('/' in p_name)>0 then array[split_part(p_name,'/',1)] else array[]::text[] end
    $$;

    insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
    values ('${actor}','owner@example.test',now(),'{"full_name":"Owner"}');
    insert into auth.sessions(id,user_id,aal,not_after)
    values ('${actorSession}','${actor}','aal2',now()+interval '1 day');
    insert into auth.mfa_factors(id,user_id,factor_type,status)
    values ('33333333-3333-4333-8333-333333333333','${actor}','totp','verified');
    insert into admin.admin_roles(key,name) values
      ('super_admin','Super Admin'),('admin','Admin'),('moderator','Moderator'),
      ('support','Support'),('auditor','Auditor');
    insert into admin.admin_profiles(auth_user_id,status) values ('${actor}','active');
    insert into admin.admin_session_registry(session_id,auth_user_id,aal_at_issue)
    values ('${actorSession}','${actor}','aal2');
    insert into admin.admin_role_assignments(auth_user_id,role_key) values ('${actor}','super_admin');
  `);
  const statements = splitSqlStatements(sql);
  assert.ok(statements.length > 100, 'migration statement splitter should preserve granular SQL statements');
  for (const [index, item] of statements.entries()) {
    try {
      await db.exec(item.statement);
    } catch (error) {
      const line = sql.slice(0, item.start).split('\n').length;
      const preview = item.statement.replace(/\s+/g, ' ').slice(0, 220);
      throw new Error(`Agency migration statement ${index + 1}/${statements.length} at line ${line} failed: ${preview} :: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  await db.exec(`
    select set_config(
      'request.jwt.claims',
      jsonb_build_object('sub','${actor}','session_id','${actorSession}','aal','aal2')::text,
      false
    )
  `);
  return db;
}

test('Production migration replays against a Production-shaped PostgreSQL schema and exposes real empty results', async () => {
  const db = await productionFixture();
  try {
    const access = await db.query(`
      select
        to_regprocedure('public.production_admin_agency_directory(jsonb)') is not null as directory_wrapper,
        to_regprocedure('public.production_admin_agency_details(uuid)') is not null as details_wrapper,
        to_regprocedure('public.production_admin_agency_mutate(text,jsonb)') is not null as mutate_wrapper,
        to_regprocedure('public.production_admin_agency_relationship_mutate(text,text,jsonb)') is not null as relationship_wrapper,
        to_regprocedure('public.production_admin_agency_register_document(jsonb)') is not null as document_wrapper,
        has_schema_privilege('authenticated','agencies','usage') as direct_schema_access,
        has_table_privilege('authenticated','agencies.agencies','select') as direct_table_access,
        has_function_privilege('authenticated','agencies.has_agency_permission(uuid,text)','execute') as helper_execute,
        has_function_privilege('authenticated','public.production_admin_agency_directory(jsonb)','execute') as public_wrapper_execute,
        has_function_privilege('anon','public.production_admin_agency_directory(jsonb)','execute') as anon_wrapper_execute,
        (select public from storage.buckets where id='agency-verification') as bucket_public,
        (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname='agencies' and c.relkind='r' and c.relrowsecurity) as rls_tables
    `);
    const row = access.rows[0];
    assert.equal(row.directory_wrapper, true);
    assert.equal(row.details_wrapper, true);
    assert.equal(row.mutate_wrapper, true);
    assert.equal(row.relationship_wrapper, true);
    assert.equal(row.document_wrapper, true);
    assert.equal(row.direct_schema_access, false);
    assert.equal(row.direct_table_access, false);
    assert.equal(row.helper_execute, false);
    assert.equal(row.public_wrapper_execute, true);
    assert.equal(row.anon_wrapper_execute, false);
    assert.equal(row.bucket_public, false);
    assert.equal(row.rls_tables, 16);

    const session = await db.query('select public.production_admin_agency_session_authorized() as allowed');
    assert.equal(session.rows[0].allowed, true);

    const result = await db.query(`select public.production_admin_agency_directory('{}'::jsonb) as value`);
    assert.deepEqual(result.rows[0].value.rows, []);
    assert.equal(result.rows[0].value.total, 0);
    assert.equal(result.rows[0].value.metrics.total_agencies, 0);
    assert.equal(result.rows[0].value.metrics.total_members, 0);
    assert.equal(result.rows[0].value.capabilities.create, true);

    const created = await db.query(`
      select public.production_admin_agency_mutate(
        'create',
        jsonb_build_object(
          'agencyName','Production Test Agency',
          'businessEmail','agency@example.test',
          'ownerUserId','${actor}'
        )
      ) as value
    `);
    assert.ok(created.rows[0].value.id);

    const afterCreate = await db.query(`select public.production_admin_agency_directory('{}'::jsonb) as value`);
    assert.equal(afterCreate.rows[0].value.total, 1);
    assert.equal(afterCreate.rows[0].value.rows[0].agency_name, 'Production Test Agency');

    const details = await db.query(`
      select public.production_admin_agency_details('${created.rows[0].value.id}'::uuid) as value
    `);
    assert.equal(details.rows[0].value.agency.agency_name, 'Production Test Agency');
    assert.deepEqual(details.rows[0].value.brands, []);
    assert.deepEqual(details.rows[0].value.creators, []);
    assert.deepEqual(details.rows[0].value.campaigns, []);

    await db.query(
      'update admin.admin_session_registry set revoked_at=now() where session_id=$1',
      [actorSession]
    );
    const revokedPlatformPermission = await db.query(
      "select admin.has_permission('agencies.read') as allowed"
    );
    assert.equal(revokedPlatformPermission.rows[0].allowed, false);

    // Agency tenant access intentionally follows the verified current Auth
    // session, not the separate platform-admin session registry.
    const memberSession = await db.query(
      'select public.production_admin_agency_session_authorized() as allowed'
    );
    assert.equal(memberSession.rows[0].allowed, true);
    await db.query(
      'update auth.sessions set not_after=now()-interval \'1 second\' where id=$1',
      [actorSession]
    );
    const expiredAuthSession = await db.query(
      'select public.production_admin_agency_session_authorized() as allowed'
    );
    assert.equal(expiredAuthSession.rows[0].allowed, false);
  } finally {
    await db.close();
  }
});
) {
      const match = input.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (match) {
        dollarTag = match[0];
        i += dollarTag.length - 1;
        continue;
      }
    }
    if (char === ';') {
      const statement = input.slice(start, i + 1).trim();
      if (statement) statements.push({ statement, start });
      start = i + 1;
    }
  }

  const tail = input.slice(start).trim();
  if (tail) statements.push({ statement: tail, start });
  return statements;
}

test('Production agency migration is an explicit candidate and targets the Production marketplace schema', () => {
  assert.match(sql, /CANDIDATE ONLY\. Not deployed to Production/i);
  assert.match(sql, /to_regclass\('public\.brands'\)/);
  assert.match(sql, /to_regclass\('public\.creators'\)/);
  assert.match(sql, /to_regclass\('public\.campaigns'\)/);
  assert.match(sql, /agency_schema_already_installed/);
  assert.match(sql, /to_regnamespace\('agencies'\) is not null/i);
  assert.doesNotMatch(sql, /end \$;/);
  assert.doesNotMatch(sql, /app_preview\.|preview\.preview_creators|production_marketplace_schema_detected|preview_only_application_schema_required/i);
  assert.doesNotMatch(sql, /\b(?:insert\s+into|update|delete\s+from)\s+public\./i);
});

test('Production agency relationships reference existing public marketplace rows without copying them', () => {
  assert.match(sql, /brand_id uuid not null references public\.brands\(id\)/i);
  assert.match(sql, /creator_id uuid not null references public\.creators\(id\)/i);
  assert.match(sql, /campaign_id uuid not null references public\.campaigns\(id\)/i);
  for (const table of [
    'agencies', 'agency_roles', 'agency_permissions', 'agency_role_permissions',
    'agency_members', 'agency_invitations', 'agency_brand_relationships',
    'agency_creator_relationships', 'agency_campaign_relationships',
    'agency_campaign_team_members', 'agency_verification_reviews',
    'agency_documents', 'agency_settings', 'agency_activity',
    'agency_audit_chain', 'agency_audit_logs',
  ]) {
    assert.match(sql, new RegExp(`create table agencies\\.${table}\\b`, 'i'), `missing ${table}`);
  }
});

test('Production agency browser access is limited to narrow authenticated public wrappers', () => {
  for (const fn of [
    'production_admin_agency_session_authorized',
    'production_admin_agency_directory',
    'production_admin_agency_details',
    'production_admin_agency_mutate',
    'production_admin_agency_relationship_mutate',
    'production_admin_agency_accept_invitation',
    'production_admin_agency_register_document',
    'production_admin_agency_storage_allowed',
  ]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}\\b`, 'i'), `missing ${fn}`);
  }
  assert.match(sql, /revoke all on function public\.production_admin_agency_session_authorized[\s\S]*?from public,anon,authenticated,service_role/i);
  assert.match(sql, /grant execute on function public\.production_admin_agency_session_authorized[\s\S]*?to authenticated/i);
  assert.match(sql, /security definer set search_path=''/i);
  assert.match(sql, /admin\.has_permission\('agencies\.read'\)/i);
  assert.match(sql, /agencies\.has_secure_session\(\)/i);
  assert.match(sql, /production_auth_sessions_schema_required/);
  assert.match(sql, /from auth\.sessions s/i);
  assert.match(sql, /s\.not_after > now\(\)/i);
});

test('agency tenant tables are deny-by-default and verification evidence stays in private Storage', () => {
  assert.match(sql, /alter table %s enable row level security/i);
  assert.match(sql, /revoke all on all tables in schema agencies from public, anon, authenticated, service_role/i);
  assert.match(sql, /values \('agency-verification','agency-verification',false,10485760/i);
  assert.match(sql, /production_storage_rls_required/);
  assert.match(sql, /agency_storage_policy_already_exists/);
  assert.match(sql, /create policy agency_verification_objects_upload[\s\S]*?for insert to authenticated/i);
  assert.match(sql, /create policy agency_verification_objects_read[\s\S]*?for select to authenticated/i);
  assert.match(sql, /agency\.documents\.write/);
  assert.match(sql, /agency\.documents\.read/);
});

async function productionFixture() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema extensions;
    create extension pgcrypto with schema extensions;
    create schema auth;
    create schema admin;
    create schema audit;
    create schema storage;

    create table auth.users(
      id uuid primary key,
      email text not null,
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    create table auth.sessions(
      id uuid primary key,
      user_id uuid not null,
      aal text not null,
      not_after timestamptz not null
    );
    create table auth.mfa_factors(
      id uuid primary key,
      user_id uuid not null,
      factor_type text not null,
      status text not null
    );
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(auth.jwt()->>'sub','')::uuid
    $$;

    create table admin.admin_roles(
      key text primary key,
      name text not null,
      description text,
      is_system boolean not null default true,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
    create table admin.admin_permissions(
      key text primary key,
      description text,
      module text not null,
      is_sensitive boolean not null default false,
      created_at timestamptz not null default now()
    );
    create table admin.admin_profiles(
      auth_user_id uuid primary key,
      status text not null
    );
    create table admin.role_permissions(
      role_key text not null,
      permission_key text not null,
      granted_by uuid,
      created_at timestamptz not null default now(),
      primary key(role_key,permission_key)
    );
    create table admin.admin_role_assignments(
      id uuid primary key default gen_random_uuid(),
      auth_user_id uuid not null,
      role_key text not null,
      granted_by uuid,
      granted_at timestamptz not null default now(),
      expires_at timestamptz,
      is_current boolean not null default true,
      revoked_at timestamptz,
      revoked_by uuid,
      revoke_reason text,
      reason text
    );
    create table admin.admin_session_registry(
      session_id uuid primary key,
      auth_user_id uuid not null,
      aal_at_issue text,
      revoked_at timestamptz
    );
    create function admin.is_active_admin() returns boolean language sql stable as $
      select exists(select 1 from admin.admin_profiles where auth_user_id=auth.uid() and status='active')
    $$;
    create function admin.has_aal2() returns boolean language sql stable as $$
      select coalesce(auth.jwt()->>'aal','aal1')='aal2'
    $$;
    create function admin.session_is_current() returns boolean language sql stable as $
      select exists(
        select 1 from admin.admin_session_registry s
        where s.session_id=(auth.jwt()->>'session_id')::uuid
          and s.auth_user_id=auth.uid() and s.revoked_at is null
      )
    $;
    create function admin.has_verified_totp_factor() returns boolean language sql stable as $$
      select exists(select 1 from auth.mfa_factors where user_id=auth.uid() and factor_type='totp' and status='verified')
    $$;
    create function admin.has_permission(p_key text) returns boolean language sql stable as $$
      select admin.is_active_admin() and admin.has_aal2() and admin.session_is_current()
        and admin.has_verified_totp_factor()
        and exists(
          select 1 from admin.admin_role_assignments a
          join admin.role_permissions rp on rp.role_key=a.role_key
          where a.auth_user_id=auth.uid() and a.is_current
            and (a.expires_at is null or a.expires_at>now())
            and rp.permission_key=p_key
        )
    $$;

    create table public.brands(id uuid primary key,user_id uuid,name text not null,status text not null);
    create table public.creators(id uuid primary key,user_id uuid,name text not null,status text not null);
    create table public.campaigns(
      id uuid primary key,owner_id uuid,brand_id uuid,title text not null,
      business_name text not null,status text not null
    );
    create table public.applications(id uuid primary key);

    create table storage.buckets(
      id text primary key,name text not null,public boolean not null default false,
      file_size_limit bigint,allowed_mime_types text[]
    );
    create table storage.objects(bucket_id text,name text,owner uuid,owner_id text);
    alter table storage.objects enable row level security;
    create function storage.foldername(p_name text) returns text[] language sql immutable as $$
      select case when position('/' in p_name)>0 then array[split_part(p_name,'/',1)] else array[]::text[] end
    $$;

    insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
    values ('${actor}','owner@example.test',now(),'{"full_name":"Owner"}');
    insert into auth.sessions(id,user_id,aal,not_after)
    values ('${actorSession}','${actor}','aal2',now()+interval '1 day');
    insert into auth.mfa_factors(id,user_id,factor_type,status)
    values ('33333333-3333-4333-8333-333333333333','${actor}','totp','verified');
    insert into admin.admin_roles(key,name) values
      ('super_admin','Super Admin'),('admin','Admin'),('moderator','Moderator'),
      ('support','Support'),('auditor','Auditor');
    insert into admin.admin_profiles(auth_user_id,status) values ('${actor}','active');
    insert into admin.admin_session_registry(session_id,auth_user_id,aal_at_issue)
    values ('${actorSession}','${actor}','aal2');
    insert into admin.admin_role_assignments(auth_user_id,role_key) values ('${actor}','super_admin');
  `);
  await db.exec(sql);
  await db.exec(`
    select set_config(
      'request.jwt.claims',
      jsonb_build_object('sub','${actor}','session_id','${actorSession}','aal','aal2')::text,
      false
    )
  `);
  return db;
}

test('Production migration replays against a Production-shaped PostgreSQL schema and exposes real empty results', async () => {
  const db = await productionFixture();
  try {
    const access = await db.query(`
      select
        to_regprocedure('public.production_admin_agency_directory(jsonb)') is not null as directory_wrapper,
        to_regprocedure('public.production_admin_agency_details(uuid)') is not null as details_wrapper,
        to_regprocedure('public.production_admin_agency_mutate(text,jsonb)') is not null as mutate_wrapper,
        to_regprocedure('public.production_admin_agency_relationship_mutate(text,text,jsonb)') is not null as relationship_wrapper,
        to_regprocedure('public.production_admin_agency_register_document(jsonb)') is not null as document_wrapper,
        has_schema_privilege('authenticated','agencies','usage') as direct_schema_access,
        has_table_privilege('authenticated','agencies.agencies','select') as direct_table_access,
        has_function_privilege('authenticated','agencies.has_agency_permission(uuid,text)','execute') as helper_execute,
        has_function_privilege('authenticated','public.production_admin_agency_directory(jsonb)','execute') as public_wrapper_execute,
        has_function_privilege('anon','public.production_admin_agency_directory(jsonb)','execute') as anon_wrapper_execute,
        (select public from storage.buckets where id='agency-verification') as bucket_public,
        (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname='agencies' and c.relkind='r' and c.relrowsecurity) as rls_tables
    `);
    const row = access.rows[0];
    assert.equal(row.directory_wrapper, true);
    assert.equal(row.details_wrapper, true);
    assert.equal(row.mutate_wrapper, true);
    assert.equal(row.relationship_wrapper, true);
    assert.equal(row.document_wrapper, true);
    assert.equal(row.direct_schema_access, false);
    assert.equal(row.direct_table_access, false);
    assert.equal(row.helper_execute, false);
    assert.equal(row.public_wrapper_execute, true);
    assert.equal(row.anon_wrapper_execute, false);
    assert.equal(row.bucket_public, false);
    assert.equal(row.rls_tables, 16);

    const session = await db.query('select public.production_admin_agency_session_authorized() as allowed');
    assert.equal(session.rows[0].allowed, true);

    const result = await db.query(`select public.production_admin_agency_directory('{}'::jsonb) as value`);
    assert.deepEqual(result.rows[0].value.rows, []);
    assert.equal(result.rows[0].value.total, 0);
    assert.equal(result.rows[0].value.metrics.total_agencies, 0);
    assert.equal(result.rows[0].value.metrics.total_members, 0);
    assert.equal(result.rows[0].value.capabilities.create, true);

    const created = await db.query(`
      select public.production_admin_agency_mutate(
        'create',
        jsonb_build_object(
          'agencyName','Production Test Agency',
          'businessEmail','agency@example.test',
          'ownerUserId','${actor}'
        )
      ) as value
    `);
    assert.ok(created.rows[0].value.id);

    const afterCreate = await db.query(`select public.production_admin_agency_directory('{}'::jsonb) as value`);
    assert.equal(afterCreate.rows[0].value.total, 1);
    assert.equal(afterCreate.rows[0].value.rows[0].agency_name, 'Production Test Agency');

    const details = await db.query(`
      select public.production_admin_agency_details('${created.rows[0].value.id}'::uuid) as value
    `);
    assert.equal(details.rows[0].value.agency.agency_name, 'Production Test Agency');
    assert.deepEqual(details.rows[0].value.brands, []);
    assert.deepEqual(details.rows[0].value.creators, []);
    assert.deepEqual(details.rows[0].value.campaigns, []);

    await db.query(
      'update admin.admin_session_registry set revoked_at=now() where session_id=$1',
      [actorSession]
    );
    const revokedPlatformPermission = await db.query(
      "select admin.has_permission('agencies.read') as allowed"
    );
    assert.equal(revokedPlatformPermission.rows[0].allowed, false);

    // Agency tenant access intentionally follows the verified current Auth
    // session, not the separate platform-admin session registry.
    const memberSession = await db.query(
      'select public.production_admin_agency_session_authorized() as allowed'
    );
    assert.equal(memberSession.rows[0].allowed, true);
    await db.query(
      'update auth.sessions set not_after=now()-interval \'1 second\' where id=$1',
      [actorSession]
    );
    const expiredAuthSession = await db.query(
      'select public.production_admin_agency_session_authorized() as allowed'
    );
    assert.equal(expiredAuthSession.rows[0].allowed, false);
  } finally {
    await db.close();
  }
});
