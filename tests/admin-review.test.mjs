import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  ADMIN_CAPABILITY_ERROR_CODES,
  ADMIN_SECTIONS,
  QUEUE_ROW_LIMIT,
  decisionValidationError,
  filterQueue,
  queueCounts,
  recordFields,
  recordTitle,
} from '../frontend/components/admin/admin-review.ts';

const creators = [
  { id: 'creator-1', display_name: 'Asha', status: 'pending', category: 'Fashion' },
  { id: 'creator-2', display_name: 'Ravi', status: 'approved', category: 'Food' },
  { id: 'creator-3', display_name: 'Meera', status: 'pending', category: 'Travel' },
];
const campaigns = [
  { id: 'campaign-1', title: 'Spring launch', status: 'pending', business_name: 'North' },
  { id: 'campaign-2', title: 'Winter launch', status: 'open', business_name: 'South' },
];

test('real admin navigation contains the fifteen explicit modules without aliases', () => {
  assert.deepEqual([...ADMIN_SECTIONS], [
    'Overview', 'Creators', 'Campaigns', 'Collaborations & Deals', 'Brands',
    'Agency Management', 'Users', 'Reports & Moderation', 'Analytics',
    'Admin & Roles', 'Security & MFA', 'Audit Logs', 'Notifications',
    'Settings', 'System Health',
  ]);
  assert.equal(new Set(ADMIN_SECTIONS).size, 15);
  assert.equal(QUEUE_ROW_LIMIT, 200);
});

test('permission and configuration errors have explicit capability states', () => {
  for (const code of ['admin_permission_denied', 'aal2_required', 'admin_environment_mismatch', 'admin_rpc_not_connected']) {
    assert.equal(ADMIN_CAPABILITY_ERROR_CODES.has(code), true, code);
  }
  assert.equal(ADMIN_CAPABILITY_ERROR_CODES.has('synthetic_error'), false);
});

test('queue filters use returned status and search values without adding records', () => {
  assert.deepEqual(filterQueue(creators, 'pending', '').map((row) => row.id), ['creator-1', 'creator-3']);
  assert.deepEqual(filterQueue(creators, 'all', 'food').map((row) => row.id), ['creator-2']);
  assert.deepEqual(filterQueue(creators, 'approved', 'asha'), []);
  assert.equal(creators.length, 3);
});

test('queue counts describe returned rows and their actual statuses', () => {
  assert.deepEqual(queueCounts(creators), { returned: 3, pending: 2, approved: 1, rejected: 0 });
  assert.deepEqual(queueCounts(campaigns), { returned: 2, pending: 1, approved: 1, rejected: 0 });
  assert.deepEqual(queueCounts([]), { returned: 0, pending: 0, approved: 0, rejected: 0 });
});

test('review decisions fail closed for stale records and invalid rejection reasons', () => {
  const pending = creators[0];
  assert.equal(decisionValidationError(pending, 'approve', ''), null);
  assert.match(decisionValidationError(pending, 'reject', '  '), /mandatory/);
  assert.match(decisionValidationError(pending, 'reject', 'x'.repeat(1001)), /1,000/);
  assert.equal(decisionValidationError(pending, 'reject', 'Incomplete profile'), null);
  assert.match(decisionValidationError(creators[1], 'approve', ''), /no longer pending/);
  assert.match(decisionValidationError(null, 'approve', ''), /Select a queue record/);
});

test('record details come from queue fields and have a safe title fallback', () => {
  assert.equal(recordTitle({ id: 'campaign-1' }, 'campaign'), 'Untitled campaign');
  const fields = recordFields({ id: 'creator-1', followers: 1200, profile_url: null });
  assert.deepEqual(fields.find((field) => field.key === 'followers'), { key: 'followers', label: 'Followers', value: '1,200' });
  assert.equal(fields.find((field) => field.key === 'profile_url').value, 'Not provided');
});

test('the duplicate synthetic route and fixture UI are absent', () => {
  assert.equal(existsSync('app/admin-preview'), false);
  for (const path of [
    'frontend/components/admin/admin-preview-data.ts',
    'frontend/components/admin/admin-preview-modules.tsx',
    'frontend/components/admin/admin-preview-ui.tsx',
    'frontend/components/admin/admin-preview-visuals.tsx',
    'frontend/components/admin/admin-preview-workspace.tsx',
    'frontend/components/admin/admin-preview.module.css',
  ]) assert.equal(existsSync(path), false, path);
  assert.equal(readFileSync('app/admin/login/page.tsx', 'utf8').includes('/admin-preview'), false);
});

test('the real dashboard retains session, AAL2, registration, server queues, and review integration', () => {
  const source = readFileSync('app/admin/page.tsx', 'utf8');
  for (const integration of [
    'adminAuth().getSession()',
    'adminAuth().mfa.getAuthenticatorAssuranceLevel()',
    'adminRpc("register_my_session")',
    'adminApi<AdminModulePayload>("creators")',
    'adminApi<AdminModulePayload>("campaigns")',
    'adminApi<{ message?: string }>("review"',
    'method: "POST"',
    'decision: action',
    'reason: action === "reject" ? reason.trim() : null',
    'adminAuth().signOut({ scope: "global" })',
  ]) assert.ok(source.includes(integration), integration);
});
