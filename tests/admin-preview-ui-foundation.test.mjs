import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_MODULES,
  ADMIN_MODULE_IDS,
  AUDIT_EVENTS,
  BRANDS,
  CAMPAIGNS,
  CREATORS,
  DEAL_STAGES,
  DEALS,
  HEALTH_SERVICES,
  NOTIFICATIONS,
  REPORTS,
  USERS,
} from '../frontend/components/admin/admin-preview-data.ts';

test('admin preview exposes exactly 15 unique modules', () => {
  assert.equal(ADMIN_MODULES.length, 15);
  assert.equal(new Set(ADMIN_MODULES.map((definition) => definition.id)).size, 15);
  assert.deepEqual(ADMIN_MODULES.map((definition) => definition.id), [...ADMIN_MODULE_IDS]);
  for (const definition of ADMIN_MODULES) {
    assert.ok(definition.label.length > 0);
    assert.ok(definition.description.length > 0);
    assert.ok(['Workspace', 'Marketplace', 'Operations', 'Administration'].includes(definition.group));
  }
});

test('synthetic directory fixtures have stable unique ids', () => {
  for (const records of [CREATORS, CAMPAIGNS, BRANDS, USERS, REPORTS, AUDIT_EVENTS, NOTIFICATIONS, DEALS]) {
    assert.ok(records.length > 0);
    assert.equal(new Set(records.map((record) => record.id)).size, records.length);
  }
});

test('collaboration fixtures preserve the complete workflow', () => {
  assert.deepEqual([...DEAL_STAGES], ['Application', 'Shortlist', 'Negotiation', 'Agreement', 'Content Creation', 'Review', 'Completion']);
  for (const deal of DEALS) assert.ok(DEAL_STAGES.includes(deal.stage));
});

test('health fixtures are explicitly simulated or unverified', () => {
  for (const service of HEALTH_SERVICES) {
    assert.match(service.status, /simulated|not verified/);
    assert.match(service.detail, /No |Demo |Secure admin/);
  }
});
