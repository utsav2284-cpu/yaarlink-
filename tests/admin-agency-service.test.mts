import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  getAgencyDirectory,
  getAgencyDetails,
  mutateAgency,
  mutateAgencyRelationship,
  registerAgencyDocument,
} from '../backend/admin-agency-service.ts';
import { AdminApiError, assertAgencySessionRpc, type AdminContext } from '../backend/admin-api.ts';

const identity = {
  sub: '11111111-1111-4111-8111-111111111111',
  session_id: '22222222-2222-4222-8222-222222222222',
  aal: 'aal2' as const,
};
const agencyId = '33333333-3333-4333-8333-333333333333';
const capabilityNames = ['update', 'verify', 'suspend', 'delete', 'members_read', 'members_manage', 'relationships_read', 'relationships_manage', 'audit_read', 'moderate', 'ownership_transfer', 'documents_read', 'documents_manage', 'settings_manage'];
const directoryCapabilities = ['create', 'update', 'verify', 'suspend', 'delete', 'members_read', 'members_manage', 'relationships_read', 'relationships_manage', 'audit_read', 'moderate', 'ownership_transfer', 'documents_read', 'documents_manage', 'settings_manage'];

function flags(names: string[]): Record<string, boolean> {
  return Object.fromEntries(names.map((name) => [name, true]));
}

function contextWith(handler: (name: string, args: unknown) => unknown, production = false) {
  const calls: Array<{ schema: string; name: string; args: unknown }> = [];
  const invoke = async (schema: string, name: string, args: unknown) => {
    calls.push({ schema, name, args });
    const result = await handler(name, args);
    return result && typeof result === 'object' && 'data' in result ? result : { data: result, error: null };
  };
  const client = {
    rpc: (name: string, args: unknown) => invoke('public', name, args),
    schema(schema: string) {
      return { rpc: (name: string, args: unknown) => invoke(schema, name, args) };
    },
  };
  const context = { identity, token: 'synthetic-token', production, client } as unknown as AdminContext;
  return { context, calls };
}

function directoryResult() {
  return {
    rows: [{ id: agencyId, agency_name: 'Example Agency', account_status: 'active', tax_identifier_hash: 'secret', internal_review_notes: 'secret' }],
    total: 1,
    metrics: { total_agencies: 1, active_agencies: 1, pending_verification: 0, verified_agencies: 0, suspended_agencies: 0, total_members: 1, managed_brands: 0, managed_creators: 0, active_campaigns: 0, private_metric: 99 },
    capabilities: { ...flags(directoryCapabilities), private_capability: true },
    page: 1, page_size: 20, total_pages: 1,
  };
}

function detailResult() {
  return {
    agency: { id: agencyId, agency_name: 'Example Agency', tax_identifier_hash: 'secret', internal_review_notes: 'secret' },
    members: [], invitations: [], roles: [], brands: [], creators: [], campaigns: [], campaign_team: [],
    activity: [], audit: [], verification_reviews: [], documents: [], settings: [],
    capabilities: flags(capabilityNames),
    members_supported: true, relationships_supported: true, audit_supported: true,
    verification_supported: true, documents_supported: true, settings_supported: true,
  };
}

test('agency directory calls the mediated RPC and strips unreviewed response fields', async () => {
  const { context, calls } = contextWith((name) => name === 'agency_directory' ? directoryResult() : detailResult());
  const result = await getAgencyDirectory(context, { q: 'Example', status: '', verification: '', sort: 'created_desc', from: null, to: null, limit: 20, offset: 0 });
  assert.equal(calls[0].schema, 'admin');
  assert.equal(calls[0].name, 'agency_directory');
  assert.deepEqual((calls[0].args as { p_filters: unknown }).p_filters, { q: 'Example', status: '', verification: '', sort: 'created_desc', from: null, to: null, limit: 20, offset: 0 });
  assert.equal(result.rows[0].agency_name, 'Example Agency');
  assert.equal('tax_identifier_hash' in result.rows[0], false);
  assert.equal('internal_review_notes' in result.rows[0], false);
  assert.equal('private_metric' in (result.metrics as Record<string, unknown>), false);
  assert.equal('private_capability' in (result.capabilities as Record<string, unknown>), false);
});

test('agency details allowlist every section and reject malformed success responses', async () => {
  const { context } = contextWith(() => detailResult());
  const result = await getAgencyDetails(context, agencyId);
  assert.equal((result.agency as Record<string, unknown>).agency_name, 'Example Agency');
  assert.equal('tax_identifier_hash' in (result.agency as Record<string, unknown>), false);
  assert.equal('internal_review_notes' in (result.agency as Record<string, unknown>), false);

  const malformed = contextWith(() => ({ ...detailResult(), members: [{ id: agencyId, member_email: { nested: true } }] }));
  await assert.rejects(getAgencyDetails(malformed.context, agencyId), (error: unknown) => error instanceof AdminApiError && error.status === 502);
  const wrongAgency = contextWith(() => ({ ...detailResult(), agency: { id: '44444444-4444-4111-8111-444444444444' } }));
  await assert.rejects(getAgencyDetails(wrongAgency.context, agencyId), (error: unknown) => error instanceof AdminApiError && error.status === 502);
});

test('agency mutations preserve validated JSON payloads and map safe errors', async () => {
  const { context, calls } = contextWith((name) => {
    if (name === 'agency_mutate') return { id: agencyId, updated: true };
    if (name === 'agency_relationship_mutate') return { id: agencyId, status: 'active' };
    if (name === 'agency_register_document') return { id: agencyId, document_type: 'registration' };
    return null;
  });
  const payload = { agencyId, city: 'Gaya' };
  await mutateAgency(context, { action: 'update', payload });
  await mutateAgencyRelationship(context, { kind: 'brand', operation: 'create', payload: { agencyId, targetId: agencyId } });
  await registerAgencyDocument(context, { agencyId, documentType: 'registration', objectPath: `${agencyId}/registration.pdf` });
  assert.deepEqual(calls.map((call) => call.name), ['agency_mutate', 'agency_relationship_mutate', 'agency_register_document']);
  assert.deepEqual((calls[0].args as { p_payload: unknown }).p_payload, payload);

  const denied = contextWith(() => ({ data: null, error: { message: 'not_authorized' } }));
  await assert.rejects(mutateAgency(denied.context, { action: 'update', payload }), (error: unknown) => error instanceof AdminApiError && error.status === 403 && error.code === 'admin_permission_denied');
  const missing = contextWith(() => ({ data: null, error: { code: 'PGRST202', message: 'function not found' } }));
  await assert.rejects(getAgencyDirectory(missing.context, { q: '', status: '', verification: '', sort: 'created_desc', from: null, to: null, limit: 20, offset: 0 }), (error: unknown) => error instanceof AdminApiError && error.status === 503 && error.code === 'agency_schema_not_available');
});

test('secure agency session predicate selects the environment-specific RPC and fails closed', async () => {
  const calls: Array<{ schema: string; name: string }> = [];
  const client = {
    rpc: async (name: string) => {
      calls.push({ schema: 'public', name });
      return { data: true, error: null };
    },
    schema(schema: string) {
      return { rpc: async (name: string) => {
        calls.push({ schema, name });
        return { data: true, error: null };
      } };
    },
  } as unknown as AdminContext['client'];
  await assertAgencySessionRpc(client);
  await assertAgencySessionRpc(client, true);
  assert.deepEqual(calls, [
    { schema: 'admin', name: 'agency_session_authorized' },
    { schema: 'public', name: 'production_admin_agency_session_authorized' },
  ]);

  const deniedClient = { schema: () => ({ rpc: async () => ({ data: false, error: null }) }) } as unknown as AdminContext['client'];
  await assert.rejects(assertAgencySessionRpc(deniedClient), (error: unknown) => error instanceof AdminApiError && error.status === 403);
});

test('Production agency service uses narrow public RPC wrappers and keeps response allowlists', async () => {
  const { context, calls } = contextWith((name) => {
    if (name === 'production_admin_agency_directory') return directoryResult();
    if (name === 'production_admin_agency_details') return detailResult();
    if (name === 'production_admin_agency_mutate') return { id: agencyId, updated: true };
    if (name === 'production_admin_agency_relationship_mutate') return { id: agencyId, status: 'active' };
    if (name === 'production_admin_agency_register_document') return { id: agencyId, document_type: 'registration' };
    return null;
  }, true);

  const directory = await getAgencyDirectory(context, { q: '', status: '', verification: '', sort: 'created_desc', from: null, to: null, limit: 20, offset: 0 });
  assert.equal(directory.rows[0].agency_name, 'Example Agency');
  assert.equal('tax_identifier_hash' in directory.rows[0], false);
  await getAgencyDetails(context, agencyId);
  await mutateAgency(context, { action: 'update', payload: { agencyId } });
  await mutateAgencyRelationship(context, { kind: 'brand', operation: 'create', payload: { agencyId, targetId: agencyId } });
  await registerAgencyDocument(context, { agencyId, documentType: 'registration', objectPath: `${agencyId}/registration.pdf` });

  assert.deepEqual(calls.map((call) => [call.schema, call.name]), [
    ['public', 'production_admin_agency_directory'],
    ['public', 'production_admin_agency_details'],
    ['public', 'production_admin_agency_mutate'],
    ['public', 'production_admin_agency_relationship_mutate'],
    ['public', 'production_admin_agency_register_document'],
  ]);
});


test('agency invitation email delivery stores only a SHA-256 token digest and never returns the raw token', async () => {
  const invitationId = '44444444-4444-4444-8444-444444444444';
  const rawToken = 'unit-test-invitation-token-0123456789abcdef';
  const sent: Array<Record<string, unknown>> = [];
  const { context, calls } = contextWith((name) => {
    if (name.endsWith('agency_details')) return detailResult();
    if (name.endsWith('agency_mutate')) return { id: invitationId, agency_id: agencyId, status: 'pending' };
    return null;
  }, true);
  const result = await mutateAgency(context, {
    action: 'invite',
    payload: { agencyId, email: 'member@example.test', role: 'manager' },
  }, {
    createToken: () => rawToken,
    appUrl: () => 'https://www.theyaar.com',
    sendInvitationEmail: async (message) => { sent.push(message as unknown as Record<string, unknown>); },
  });
  const mutation = calls.find((call) => call.name === 'production_admin_agency_mutate');
  const storedPayload = (mutation?.args as { p_payload: Record<string, unknown> }).p_payload;
  const expectedHash = createHash('sha256').update(rawToken, 'utf8').digest('hex');
  assert.equal(storedPayload.tokenHash, expectedHash);
  assert.equal('token' in storedPayload, false);
  assert.equal(result.delivery, 'sent');
  assert.equal(result.id, invitationId);
  assert.equal(JSON.stringify(result).includes(rawToken), false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'member@example.test');
  assert.match(String(sent[0].invitationUrl), /#token=/);
  assert.equal(String(sent[0].invitationUrl).includes('?token='), false);
});

test('resending an agency invitation rotates the digest and reports email failures without exposing the token', async () => {
  const invitationId = '55555555-5555-4555-8555-555555555555';
  const rawToken = 'unit-test-resend-token-0123456789abcdef';
  const details = { ...detailResult(), invitations: [{ id: invitationId, email: 'member@example.test', agency_role: 'viewer', status: 'pending' }] };
  const { context, calls } = contextWith((name) => {
    if (name.endsWith('agency_details')) return details;
    if (name.endsWith('agency_mutate')) return { id: invitationId, agency_id: agencyId, status: 'pending' };
    return null;
  }, true);
  const result = await mutateAgency(context, {
    action: 'resend_invitation',
    payload: { agencyId, invitationId },
  }, {
    createToken: () => rawToken,
    appUrl: () => 'https://www.theyaar.com',
    sendInvitationEmail: async () => { throw new Error('provider unavailable'); },
  });
  const mutation = calls.find((call) => call.name === 'production_admin_agency_mutate');
  const storedPayload = (mutation?.args as { p_payload: Record<string, unknown> }).p_payload;
  assert.equal(storedPayload.tokenHash, createHash('sha256').update(rawToken, 'utf8').digest('hex'));
  assert.equal(result.delivery, 'failed');
  assert.equal(JSON.stringify(result).includes(rawToken), false);
});
