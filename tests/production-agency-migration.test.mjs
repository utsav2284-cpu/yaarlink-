import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const sql = await readFile(new URL('../supabase/production/0004_agency_management.sql', import.meta.url), 'utf8');

test('Production agency migration is an explicit candidate and targets the Production marketplace schema', () => {
  assert.match(sql, /CANDIDATE ONLY\. Not deployed to Production/i);
  assert.match(sql, /to_regclass\('public\.brands'\)/);
  assert.match(sql, /to_regclass\('public\.creators'\)/);
  assert.match(sql, /to_regclass\('public\.campaigns'\)/);
  assert.match(sql, /agency_schema_already_installed/);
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
});

test('agency tenant tables are deny-by-default and verification evidence stays in private Storage', () => {
  assert.match(sql, /alter table %s enable row level security/i);
  assert.match(sql, /revoke all on all tables in schema agencies from public, anon, authenticated, service_role/i);
  assert.match(sql, /values \('agency-verification','agency-verification',false,10485760/i);
  assert.match(sql, /create policy agency_verification_objects_upload[\s\S]*?for insert to authenticated/i);
  assert.match(sql, /create policy agency_verification_objects_read[\s\S]*?for select to authenticated/i);
  assert.match(sql, /agency\.documents\.write/);
  assert.match(sql, /agency\.documents\.read/);
});
