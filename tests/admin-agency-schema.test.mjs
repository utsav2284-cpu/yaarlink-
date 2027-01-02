import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const migrations = [
  'supabase/preview/supabase/migrations/20270101060851_20270102000001_admin_preview_agency_schema.sql',
  'supabase/preview/supabase/migrations/20270101060926_20270102000002_admin_preview_agency_read_rpc.sql',
  'supabase/preview/supabase/migrations/20270101061003_20270102000003_admin_preview_agency_mutation_rpc.sql',
  'supabase/preview/supabase/migrations/20270101061021_20270102000004_admin_preview_agency_relationship_rpc.sql',
  'supabase/preview/supabase/migrations/20270101061037_20270102000005_admin_preview_agency_invitation_document_rpc.sql',
];
const actor = '11111111-1111-4111-8111-111111111111';
const owner = '22222222-2222-4222-8222-222222222222';
const member = '33333333-3333-4333-8333-333333333333';
const outsider = '44444444-4444-4111-8111-444444444444';
const actorSession = '55555555-5555-4555-8555-555555555555';
const memberSession = '66666666-6666-4666-8666-666666666666';
const outsiderSession = '77777777-7777-4777-8777-777777777777';

async function fixture() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema extensions; create extension pgcrypto with schema extensions;
    create schema auth; create schema admin; create schema preview; create schema app_preview; create schema storage;
    create table auth.users(
      id uuid primary key,email text not null,email_confirmed_at timestamptz,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    create table auth.sessions(id uuid primary key,user_id uuid not null,aal text not null,not_after timestamptz not null);
    create table auth.mfa_factors(id uuid primary key,user_id uuid not null,factor_type text not null,status text not null);
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    create table admin.admin_roles(
      key text primary key,name text not null,description text,is_system boolean not null default true,
      created_at timestamptz not null default now(),updated_at timestamptz not null default now()
    );
    create table admin.admin_permissions(
      key text primary key,description text,module text not null,is_sensitive boolean not null default false,
      created_at timestamptz not null default now()
    );
    create table admin.role_permissions(
      role_key text not null,permission_key text not null,granted_by uuid,created_at timestamptz not null default now(),
      primary key(role_key,permission_key)
    );
    create table admin.admin_role_assignments(
      id uuid primary key default gen_random_uuid(),auth_user_id uuid not null,role_key text not null,
      granted_by uuid,granted_at timestamptz not null default now(),expires_at timestamptz,
      is_current boolean not null default true,revoked_at timestamptz,revoked_by uuid,revoke_reason text,reason text
    );
    create function admin.has_verified_totp_factor() returns boolean language sql stable as $$
      select exists(select 1 from auth.mfa_factors where user_id=auth.uid() and factor_type='totp' and status='verified')
    $$;
    create function admin.has_permission(p_key text) returns boolean language sql stable as $$
      select coalesce(auth.jwt()->>'aal','aal1')='aal2'
        and exists(select 1 from auth.mfa_factors where user_id=auth.uid() and factor_type='totp' and status='verified')
        and exists(
          select 1 from admin.admin_role_assignments a join admin.role_permissions rp on rp.role_key=a.role_key
          where a.auth_user_id=auth.uid() and a.is_current and (a.expires_at is null or a.expires_at>now())
            and rp.permission_key=p_key
        )
    $$;
    create table preview.preview_creators(id uuid primary key);
    create table preview.preview_campaigns(id uuid primary key);
    create table app_preview.brands(id uuid primary key,user_id uuid,name text not null,status text not null);
    create table app_preview.creators(id uuid primary key,user_id uuid,name text not null,status text not null);
    create table app_preview.campaigns(
      id uuid primary key,owner_id uuid,brand_id uuid,title text not null,business_name text not null,status text not null
    );
    create table storage.buckets(
      id text primary key,name text not null,public boolean not null default false,
      file_size_limit bigint,allowed_mime_types text[]
    );
    create table storage.objects(bucket_id text,name text,owner uuid,owner_id text);
    insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
      ('${actor}','actor@example.test',now(),'{"full_name":"Actor"}'),
      ('${owner}','owner@example.test',now(),'{"full_name":"Owner"}'),
      ('${member}','member@example.test',now(),'{"full_name":"Member"}'),
      ('${outsider}','outsider@example.test',now(),'{"full_name":"Outsider"}');
    insert into auth.sessions(id,user_id,aal,not_after) values
      ('${actorSession}','${actor}','aal2',now()+interval '1 day'),
      ('${memberSession}','${member}','aal2',now()+interval '1 day'),
      ('${outsiderSession}','${outsider}','aal2',now()+interval '1 day');
    insert into auth.mfa_factors(id,user_id,factor_type,status) values
      ('88888888-8888-4888-8888-888888888888','${actor}','totp','verified'),
      ('99999999-9999-4999-8999-999999999999','${member}','totp','verified'),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','${outsider}','totp','verified');
    insert into admin.admin_roles(key,name) values
      ('super_admin','Super Admin'),('admin','Admin'),('auditor','Auditor'),('support','Support'),('moderator','Moderator');
    insert into admin.admin_role_assignments(auth_user_id,role_key,is_current) values ('${actor}','super_admin',true);
  `);
  for (const file of migrations) await db.exec(await readFile(file, 'utf8'));
  return db;
}

async function jwt(db, user, session, aal = 'aal2') {
  await db.exec(`select set_config('request.jwt.claims', jsonb_build_object('sub','${user}','session_id','${session}','aal','${aal}')::text, false)`);
}

async function createAgency(db, name = 'Example Agency') {
  const sqlName = name.replaceAll("'", "''");
  const result = await db.query(`select admin.agency_mutate('create', jsonb_build_object(
    'agencyName','${sqlName}','businessEmail','agency@example.test','ownerUserId','${owner}'
  )) as value`);
  return result.rows[0].value.agency_id;
}

test('agency migrations replay with fail-closed ACLs and real empty metrics', async () => {
  const db = await fixture();
  try {
    await jwt(db, actor, actorSession);
    const objects = await db.query(`select
      to_regprocedure('admin.agency_directory(jsonb)') is not null as directory,
      to_regprocedure('admin.agency_details(uuid)') is not null as details,
      to_regprocedure('admin.agency_mutate(text,jsonb)') is not null as mutate,
      to_regprocedure('admin.agency_relationship_mutate(text,text,jsonb)') is not null as relationships,
      to_regprocedure('admin.agency_accept_invitation(uuid,bytea)') is not null as accept,
      to_regprocedure('admin.agency_register_document(jsonb)') is not null as documents,
      (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='agencies' and c.relkind='r' and c.relrowsecurity) as rls_tables,
      has_schema_privilege('authenticated','agencies','usage') as agency_schema_access,
      has_table_privilege('authenticated','agencies.agencies','select') as agency_table_access,
      has_function_privilege('authenticated','admin.agency_directory(jsonb)','execute') as directory_execute,
      has_function_privilege('authenticated','agencies.has_agency_permission(uuid,text)','execute') as helper_execute,
      (select public from storage.buckets where id='agency-verification') as bucket_public`);
    assert.equal(objects.rows[0].directory, true);
    assert.equal(objects.rows[0].details, true);
    assert.equal(objects.rows[0].mutate, true);
    assert.equal(objects.rows[0].relationships, true);
    assert.equal(objects.rows[0].accept, true);
    assert.equal(objects.rows[0].documents, true);
    assert.ok(objects.rows[0].rls_tables >= 15);
    assert.equal(objects.rows[0].agency_schema_access, false);
    assert.equal(objects.rows[0].agency_table_access, false);
    assert.equal(objects.rows[0].directory_execute, true);
    assert.equal(objects.rows[0].helper_execute, false);
    assert.equal(objects.rows[0].bucket_public, false);

    const empty = await db.query("select admin.agency_directory('{}'::jsonb) as value");
    assert.deepEqual(empty.rows[0].value.rows, []);
    assert.equal(empty.rows[0].value.total, 0);
    assert.equal(empty.rows[0].value.metrics.total_agencies, 0);
    assert.equal(empty.rows[0].value.metrics.total_members, 0);
    assert.equal(empty.rows[0].value.capabilities.create, true);
    assert.equal((await db.query('select count(*)::int as n from agencies.agencies')).rows[0].n, 0);
    assert.equal((await db.query('select count(*)::int as n from auth.users')).rows[0].n, 4);
  } finally {
    await db.close();
  }
});

test('agency create, directory, detail projection and identity-bound invitation work', async () => {
  const db = await fixture();
  try {
    await jwt(db, actor, actorSession);
    const agencyId = await createAgency(db);
    assert.match(agencyId, /^[0-9a-f-]{36}$/);
    assert.equal((await db.query('select count(*)::int as n from agencies.agency_members where agency_id=$1 and agency_role=\'owner\' and membership_status=\'active\'', [agencyId])).rows[0].n, 1);
    assert.equal((await db.query('select count(*)::int as n from admin.admin_role_assignments where auth_user_id=$1', [owner])).rows[0].n, 0);
    assert.equal((await db.query('select count(*)::int as n from agencies.agency_audit_logs where agency_id=$1', [agencyId])).rows[0].n, 1);

    const directory = await db.query("select admin.agency_directory(jsonb_build_object('q','Example','limit',10)) as value");
    assert.equal(directory.rows[0].value.total, 1);
    assert.equal(directory.rows[0].value.rows[0].agency_name, 'Example Agency');
    assert.equal(directory.rows[0].value.metrics.total_members, 1);
    assert.equal('tax_identifier_hash' in directory.rows[0].value.rows[0], false);

    const details = await db.query('select admin.agency_details($1) as value', [agencyId]);
    assert.equal(details.rows[0].value.agency.id, agencyId);
    assert.equal(details.rows[0].value.members.length, 1);
    assert.equal(details.rows[0].value.members_supported, true);
    assert.equal(JSON.stringify(details.rows[0].value).includes('token_hash'), false);
    assert.equal('internal_review_notes' in details.rows[0].value.agency, false);

    const invitation = await db.query(`select admin.agency_mutate('invite', jsonb_build_object(
      'agencyId','${agencyId}','email','member@example.test','role','viewer'
    )) as value`);
    const invitationId = invitation.rows[0].value.id;
    assert.equal(invitation.rows[0].value.delivery, 'identity_bound');
    await jwt(db, member, memberSession);
    const accepted = await db.query('select admin.agency_accept_invitation($1) as value', [invitationId]);
    assert.equal(accepted.rows[0].value.membership_status, 'active');
    assert.equal(accepted.rows[0].value.already_member, false);
    const memberDetails = await db.query('select admin.agency_details($1) as value', [agencyId]);
    assert.equal(memberDetails.rows[0].value.agency.id, agencyId);
    assert.equal(memberDetails.rows[0].value.members_supported, false);
    assert.equal(memberDetails.rows[0].value.capabilities.update, false);

    await jwt(db, outsider, outsiderSession);
    await assert.rejects(db.query('select admin.agency_details($1)', [agencyId]), /not_authorized/);
  } finally {
    await db.close();
  }
});

test('verification, settings, suspension and soft deletion preserve real state and audit records', async () => {
  const db = await fixture();
  try {
    await jwt(db, actor, actorSession);
    const agencyId = await createAgency(db);
    await db.query(`select admin.agency_mutate('review', jsonb_build_object(
      'agencyId','${agencyId}','decision','under_review','checklist','{"identity":true}'::jsonb,'internalNotes','Review note'
    ))`);
    await db.query(`select admin.agency_mutate('review', jsonb_build_object(
      'agencyId','${agencyId}','decision','verified'
    ))`);
    assert.equal((await db.query('select verification_status from agencies.agencies where id=$1', [agencyId])).rows[0].verification_status, 'verified');
    assert.equal((await db.query('select count(*)::int as n from agencies.agency_verification_reviews where agency_id=$1', [agencyId])).rows[0].n, 2);

    await db.query(`select admin.agency_mutate('update_settings', jsonb_build_object(
      'agencyId','${agencyId}','settings',jsonb_build_object(
        'default_currency','INR','timezone','Asia/Kolkata','notifications_enabled',true,'campaign_visibility','private'
      )
    ))`);
    assert.equal((await db.query('select count(*)::int as n from agencies.agency_settings where agency_id=$1', [agencyId])).rows[0].n, 4);
    await assert.rejects(db.query(`select admin.agency_mutate('update_settings', jsonb_build_object(
      'agencyId','${agencyId}','settings',jsonb_build_object('unexpected','value')
    ))`), /invalid_settings/);

    await db.query(`select admin.agency_mutate('suspend', jsonb_build_object('agencyId','${agencyId}','reason','Preview review'))`);
    const suspended = await db.query('select account_status,verification_status,verification_status_before_suspension from agencies.agencies where id=$1', [agencyId]);
    assert.deepEqual(suspended.rows[0], { account_status: 'suspended', verification_status: 'suspended', verification_status_before_suspension: 'verified' });
    await assert.rejects(db.query(`select admin.agency_mutate('update', jsonb_build_object('agencyId','${agencyId}','city','Gaya'))`), /agency_suspended/);
    await db.query(`select admin.agency_mutate('reactivate', jsonb_build_object('agencyId','${agencyId}'))`);
    assert.equal((await db.query('select verification_status from agencies.agencies where id=$1', [agencyId])).rows[0].verification_status, 'verified');

    await db.query(`select admin.agency_mutate('delete', jsonb_build_object('agencyId','${agencyId}','reason','Preview cleanup'))`);
    assert.equal((await db.query('select account_status from agencies.agencies where id=$1', [agencyId])).rows[0].account_status, 'deleted');
    assert.equal((await db.query("select admin.agency_directory('{}'::jsonb) as value")).rows[0].value.total, 0);
    assert.equal((await db.query("select admin.agency_directory(jsonb_build_object('status','deleted')) as value")).rows[0].value.total, 1);
    await assert.rejects(db.query('select admin.agency_details($1)', [agencyId]), /agency_not_found/);
    await assert.rejects(db.query('update agencies.agency_audit_logs set action=$1 where agency_id=$2', ['changed', agencyId]), /append_only_agency_record/);
    await assert.rejects(db.query('delete from agencies.agency_activity where agency_id=$1', [agencyId]), /append_only_agency_record/);
  } finally {
    await db.close();
  }
});

test('relationships are explicit, source rows are untouched, and campaign teams are tenant-bound', async () => {
  const db = await fixture();
  const brand = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const creator = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  const campaign = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  try {
    await jwt(db, actor, actorSession);
    const agencyId = await createAgency(db);
    await db.exec(`insert into app_preview.brands values ('${brand}','${owner}','Real Brand','active');
      insert into app_preview.creators values ('${creator}','${owner}','Real Creator','active');
      insert into app_preview.campaigns values ('${campaign}','${owner}','${brand}','Real Campaign','Real Business','open');`);
    const invitation = await db.query(`select admin.agency_mutate('invite', jsonb_build_object(
      'agencyId','${agencyId}','email','member@example.test','role','viewer'
    )) as value`);
    const invitationId = invitation.rows[0].value.id;
    await jwt(db, member, memberSession);
    await db.query('select admin.agency_accept_invitation($1)', [invitationId]);
    await jwt(db, actor, actorSession);
    const memberId = (await db.query('select id from agencies.agency_members where agency_id=$1 and user_id=$2', [agencyId, member])).rows[0].id;

    const brandRelationship = await db.query(`select admin.agency_relationship_mutate('brand','create',jsonb_build_object(
      'agencyId','${agencyId}','targetId','${brand}','exclusive',true,'startDate','2027-01-01','endDate','2027-12-31'
    )) as value`);
    const creatorRelationship = await db.query(`select admin.agency_relationship_mutate('creator','create',jsonb_build_object(
      'agencyId','${agencyId}','targetId','${creator}','commissionRate','12.50'
    )) as value`);
    const campaignRelationship = await db.query(`select admin.agency_relationship_mutate('campaign','create',jsonb_build_object(
      'agencyId','${agencyId}','targetId','${campaign}','responsibilities','Preview delivery'
    )) as value`);
    assert.equal(brandRelationship.rows[0].value.status, 'pending');
    assert.equal(creatorRelationship.rows[0].value.status, 'requested');
    assert.equal(campaignRelationship.rows[0].value.status, 'assigned');
    assert.equal((await db.query('select count(*)::int as n from app_preview.brands')).rows[0].n, 1);
    assert.equal((await db.query('select count(*)::int as n from agencies.agency_brand_relationships')).rows[0].n, 1);

    const team = await db.query(`select admin.agency_relationship_mutate('campaign','assign_team',jsonb_build_object(
      'relationshipId','${campaignRelationship.rows[0].value.id}','memberIds',jsonb_build_array('${memberId}'),'performanceVisibility',true
    )) as value`);
    assert.equal(team.rows[0].value.assigned_count, 1);
    await assert.rejects(db.query(`select admin.agency_relationship_mutate('campaign','assign_team',jsonb_build_object(
      'relationshipId','${campaignRelationship.rows[0].value.id}','memberIds',jsonb_build_array('${outsider}')
    ))`), /cross_agency_campaign_assignment|invalid_member_id/);

    const secondAgency = await createAgency(db, 'Second Agency');
    await assert.rejects(db.query(`select admin.agency_relationship_mutate('brand','update',jsonb_build_object(
      'relationshipId','${brandRelationship.rows[0].value.id}','agencyId','${secondAgency}','status','active'
    ))`), /cross_agency_relationship/);
    await db.query(`select admin.agency_relationship_mutate('creator','approve',jsonb_build_object(
      'relationshipId','${creatorRelationship.rows[0].value.id}'
    ))`);
    await db.query(`select admin.agency_relationship_mutate('creator','update',jsonb_build_object(
      'relationshipId','${creatorRelationship.rows[0].value.id}','status','active'
    ))`);
    assert.equal((await db.query('select status from agencies.agency_creator_relationships where id=$1', [creatorRelationship.rows[0].value.id])).rows[0].status, 'active');
    await db.query(`select admin.agency_relationship_mutate('campaign','end',jsonb_build_object(
      'relationshipId','${campaignRelationship.rows[0].value.id}'
    ))`);
    assert.equal((await db.query('select status from agencies.agency_campaign_relationships where id=$1', [campaignRelationship.rows[0].value.id])).rows[0].status, 'completed');
  } finally {
    await db.close();
  }
});

test('token invitations require AAL2 and the exact stored digest', async () => {
  const db = await fixture();
  const tokenHash = '11'.repeat(32);
  const wrongHash = '22'.repeat(32);
  try {
    await jwt(db, actor, actorSession);
    const agencyId = await createAgency(db);
    const invitation = await db.query(`select admin.agency_mutate('invite', jsonb_build_object(
      'agencyId','${agencyId}','email','outsider@example.test','role','member','tokenHash','${tokenHash}'
    )) as value`);
    const invitationId = invitation.rows[0].value.id;
    await jwt(db, outsider, outsiderSession, 'aal1');
    await assert.rejects(db.query('select admin.agency_accept_invitation($1)', [invitationId]), /invitation_requires_aal2_mfa/);
    await jwt(db, outsider, outsiderSession);
    await assert.rejects(db.query(`select admin.agency_accept_invitation('${invitationId}',decode('${wrongHash}','hex'))`), /invitation_token_invalid/);
    const accepted = await db.query(`select admin.agency_accept_invitation('${invitationId}',decode('${tokenHash}','hex')) as value`);
    assert.equal(accepted.rows[0].value.membership_status, 'active');
    assert.equal((await db.query('select length(token_hash) as n from agencies.agency_invitations where id=$1', [invitationId])).rows[0].n, 32);
  } finally {
    await db.close();
  }
});

test('ownership transfer keeps one owner and never creates platform assignments', async () => {
  const db = await fixture();
  try {
    await jwt(db, actor, actorSession);
    const agencyId = await createAgency(db);
    const invitation = await db.query(`select admin.agency_mutate('invite', jsonb_build_object(
      'agencyId','${agencyId}','email','member@example.test','role','manager'
    )) as value`);
    const invitationId = invitation.rows[0].value.id;
    await jwt(db, member, memberSession);
    await db.query('select admin.agency_accept_invitation($1)', [invitationId]);
    await jwt(db, actor, actorSession);
    await db.query(`select admin.agency_mutate('transfer_ownership',jsonb_build_object(
      'agencyId','${agencyId}','newOwnerUserId','${member}'
    ))`);
    const owners = await db.query('select user_id,agency_role from agencies.agency_members where agency_id=$1 and membership_status=\'active\' order by user_id', [agencyId]);
    assert.equal(owners.rows.filter((row) => row.agency_role === 'owner').length, 1);
    assert.equal(owners.rows.find((row) => row.user_id === member).agency_role, 'owner');
    assert.equal(owners.rows.find((row) => row.user_id === owner).agency_role, 'manager');
    assert.equal((await db.query('select count(*)::int as n from admin.admin_role_assignments where auth_user_id=$1', [member])).rows[0].n, 0);
    await assert.rejects(db.query(`insert into admin.admin_role_assignments(auth_user_id,role_key,is_current) values ('${member}','owner',true)`), /agency_roles_cannot_be_platform_assignments/);
    await assert.rejects(db.query('update agencies.agency_members set agency_role=$1 where agency_id=$2 and agency_role=\'owner\'', ['viewer', agencyId]), /agency_requires_exactly_one_active_owner/);
  } finally {
    await db.close();
  }
});

test('agency migrations refuse a Production-like marketplace schema', async () => {
  const db = await fixture();
  try {
    await db.exec('create table public.creators(id uuid primary key)');
    await assert.rejects(db.exec(await readFile(migrations[0], 'utf8')), /production_marketplace_schema_detected/);
  } finally {
    await db.close();
  }
});

test('invitation metadata and private document registration execute against real rows', async () => {
  const db = await fixture();
  try {
    await jwt(db, actor, actorSession);
    const agencyId = await createAgency(db);
    const invitation = await db.query(`select admin.agency_mutate('invite', jsonb_build_object(
      'agencyId','${agencyId}','email','member@example.test','role','viewer'
    )) as value`);
    const invitationId = invitation.rows[0].value.id;
    await jwt(db, member, memberSession);
    await db.query('select admin.agency_accept_invitation($1)', [invitationId]);
    assert.equal((await db.query('select invited_by from agencies.agency_members where agency_id=$1 and user_id=$2', [agencyId, member])).rows[0].invited_by, actor);

    await jwt(db, actor, actorSession);
    const objectPath = `${agencyId}/registration.pdf`;
    await db.query('insert into storage.objects(bucket_id,name,owner,owner_id) values ($1,$2,$3,$4)', ['agency-verification', objectPath, actor, actor]);
    const registered = await db.query(`select admin.agency_register_document(jsonb_build_object(
      'agencyId','${agencyId}','documentType','registration','objectPath','${objectPath}'
    )) as value`);
    assert.equal(registered.rows[0].value.document_type, 'registration');
    assert.equal((await db.query('select object_path from agencies.agency_documents where agency_id=$1', [agencyId])).rows[0].object_path, objectPath);
    const details = await db.query('select admin.agency_details($1) as value', [agencyId]);
    assert.equal(details.rows[0].value.documents.length, 1);
    assert.equal(JSON.stringify(details.rows[0].value).includes('token_hash'), false);
    await assert.rejects(db.query(`select admin.agency_register_document(jsonb_build_object(
      'agencyId','${agencyId}','documentType','registration','objectPath','${agencyId}/missing.pdf'
    ))`), /document_object_not_owned/);
  } finally {
    await db.close();
  }
});

test('agency members receive only their own directory rows and secure-session checks fail closed', async () => {
  const db = await fixture();
  try {
    await jwt(db, actor, actorSession);
    const ownAgency = await createAgency(db, 'Member Agency');
    const otherAgency = await createAgency(db, 'Other Agency');
    const invitation = await db.query(`select admin.agency_mutate('invite', jsonb_build_object(
      'agencyId','${ownAgency}','email','member@example.test','role','manager'
    )) as value`);
    const invitationId = invitation.rows[0].value.id;
    await jwt(db, member, memberSession);
    assert.equal((await db.query('select admin.agency_session_authorized() as value')).rows[0].value, true);
    await db.query('select admin.agency_accept_invitation($1)', [invitationId]);
    const directory = await db.query("select admin.agency_directory('{}'::jsonb) as value");
    assert.equal(directory.rows[0].value.total, 1);
    assert.equal(directory.rows[0].value.rows[0].id, ownAgency);
    assert.notEqual(directory.rows[0].value.rows[0].id, otherAgency);
    assert.equal(directory.rows[0].value.metrics.total_agencies, 1);
    assert.equal(directory.rows[0].value.metrics.total_members, 2);
    assert.equal(directory.rows[0].value.capabilities.members_manage, true);
    await assert.rejects(db.query('select admin.agency_details($1)', [otherAgency]), /not_authorized/);

    await jwt(db, outsider, outsiderSession);
    assert.equal((await db.query('select admin.agency_session_authorized() as value')).rows[0].value, true);
    await assert.rejects(db.query("select admin.agency_directory('{}'::jsonb)"), /not_authorized/);

    await jwt(db, member, memberSession, 'aal1');
    assert.equal((await db.query('select admin.agency_session_authorized() as value')).rows[0].value, false);
    await assert.rejects(db.query("select admin.agency_directory('{}'::jsonb)"), /not_authorized/);
    assert.equal((await db.query('select count(*)::int as n from admin.admin_role_assignments where auth_user_id=$1', [member])).rows[0].n, 0);
  } finally {
    await db.close();
  }
});
