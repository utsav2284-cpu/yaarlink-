import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const sql = await readFile(new URL('../supabase/preview/supabase/migrations/20270102065633_admin_preview_agency_storage.sql', import.meta.url), 'utf8');

test('Preview agency document storage stays private and is scoped to AAL2 agency permissions', () => {
  assert.match(sql, /values \('agency-verification','agency-verification',false,10485760/i);
  assert.match(sql, /preview_storage_rls_required/i);
  assert.match(sql, /agencies\.has_secure_session\(\)/i);
  assert.match(sql, /agency\.documents\.read/i);
  assert.match(sql, /agency\.documents\.write/i);
  assert.match(sql, /create policy agency_verification_objects_upload[\s\S]*?for insert to authenticated/i);
  assert.match(sql, /create policy agency_verification_objects_read[\s\S]*?for select to authenticated/i);
  assert.match(sql, /create policy agency_verification_objects_delete[\s\S]*?for delete to authenticated/i);
  assert.match(sql, /not exists \([\s\S]*?from agencies\.agency_documents/i);
});
