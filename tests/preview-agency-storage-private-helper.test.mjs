import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const sql = await readFile(new URL('../supabase/preview/supabase/migrations/20270102065800_admin_preview_agency_storage_private_helper.sql', import.meta.url), 'utf8');

test('Preview Storage helper is private to the non-exposed agencies schema', () => {
  assert.match(sql, /create function agencies\.storage_object_allowed\(\s*p_object_name text,\s*p_permission text\s*\)/i);
  assert.match(sql, /security definer set search_path=''/i);
  assert.match(sql, /auth\.uid\(\) is null/i);
  assert.match(sql, /agencies\.has_secure_session\(\)/i);
  assert.match(sql, /grant usage on schema agencies to authenticated/i);
  assert.match(sql, /grant execute on function agencies\.storage_object_allowed\(text,text\) to authenticated/i);
  assert.match(sql, /drop function public\.preview_admin_agency_storage_allowed\(text,text\)/i);
  assert.match(sql, /create policy agency_verification_objects_upload[\s\S]*?agencies\.storage_object_allowed/i);
  assert.match(sql, /create policy agency_verification_objects_read[\s\S]*?agencies\.storage_object_allowed/i);
  assert.match(sql, /create policy agency_verification_objects_delete[\s\S]*?agencies\.storage_object_allowed/i);
});
