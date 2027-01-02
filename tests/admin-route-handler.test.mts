import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAdminRequest } from '../backend/admin-route-handler.ts';
import { AdminApiError, assertAdminPermissionRpcResult, readAdminJson } from '../backend/admin-api.ts';
import { AdminTargetError, assertAdminDatabaseTarget } from '../backend/admin-database-target.ts';
import { classifyAdminRestProbe } from '../backend/admin-rest-health.ts';

const identity = {
  sub: '11111111-1111-4111-8111-111111111111',
  session_id: '22222222-2222-4222-8222-222222222222',
  aal: 'aal2',
};
const context = {
  identity,
  token: 'synthetic-token',
  production: false,
  client: {
    auth: { getUser: async () => ({ data: { user: { id: identity.sub } }, error: null }) },
    schema: () => ({ rpc: async () => ({ data: true, error: null }) }),
  },
};
const creator = { id: '11111111-1111-4111-8111-111111111111', display_name: 'Asha Example', status: 'pending' };
const campaign = { id: '66666666-6666-4111-8111-111111111111', title: 'Spring Example', status: 'pending' };
const auditRow = {
  id: '1', occurred_at: '2026-01-01T00:00:00Z', actor_auth_user_id: identity.sub,
  action: 'report.resolve', resource_type: 'report', resource_id: 'report-1', outcome: 'success',
  reason: 'must not be exported', before: { secret: true }, after: { secret: true },
};

function dependencies(overrides = {}) {
  const calls = [];
  const base = {
    requireAdminPermission: async (_request, permission) => { calls.push(['authorize', permission]); return context; },
    requireAdminSession: async (_request) => { calls.push(['session', 'agencies']); return context; },
    getAgencyDirectory: async () => ({
      rows: [{ id: 'agency-1', agency_name: 'Synthetic Agency', account_status: 'active', verification_status: 'pending' }],
      total: 1,
      metrics: { total_agencies: 1, active_agencies: 1, pending_verification: 1, verified_agencies: 0, suspended_agencies: 0, total_members: 1, managed_brands: 0, managed_creators: 0, active_campaigns: 0 },
      capabilities: { create: true, update: true, verify: false, suspend: false, delete: false, members_read: true, members_manage: true, relationships_read: true, relationships_manage: true, audit_read: true, moderate: false, ownership_transfer: true, documents_read: true, documents_manage: true, settings_manage: true },
      page: 1, page_size: 20, total_pages: 1,
    }),
    getAgencyDetails: async () => ({ agency: { id: 'agency-1', agency_name: 'Synthetic Agency' } }),
    mutateAgency: async () => ({ id: 'agency-1', updated: true }),
    mutateAgencyRelationship: async () => ({ id: 'relationship-1', status: 'active' }),
    registerAgencyDocument: async () => ({ id: 'document-1', document_type: 'registration' }),
    decideReport: async () => ({ id: 'report-1', status: 'resolved' }),
    getAnalytics: async () => ({ series: [{ day: '2026-01-01', metric: 'creators', value: 2 }], totals: { creators: 2 }, range: { from: '2026-01-01', to: '2026-01-01' } }),
    getSettings: async () => ({ policy: { defaultExpiryDays: 45, maxExpiryDays: 180 }, updated_at: null }),
    listBrands: async () => [{ id: 'brand-1', name: 'North Example', status: 'active' }],
    listCollaborations: async () => [{ id: 'application-1', campaign_title: 'Spring Example', status: 'applied' }],
    listNotifications: async () => [{ id: 'notification-1', kind: 'application', status: 'sent' }],
    listReports: async () => ({ rows: [{ id: 'report-1', target_title: 'Asha Example', status: 'open' }], history: [] }),
    listUsers: async () => [{ id: identity.sub, name: 'Synthetic User', active_sessions: 1 }],
    revokeUserSessions: async () => ({ revoked: 1 }),
    saveSettings: async () => ({ defaultExpiryDays: 45, maxExpiryDays: 180 }),
    searchAppAudit: async () => ({ rows: [auditRow], total: 1 }),
    decideMarketplace: async () => undefined,
    getAdminDirectory: async () => ({ profiles: [{ auth_user_id: identity.sub, display_name: 'Synthetic Admin' }], roles: [], assignments: [], invitations: [], profiles_supported: true, roles_supported: true, assignments_supported: true, invitations_supported: false, role_writes_supported: false, capability_metadata_complete: true }),
    getMarketplaceQueue: async (_context, kind) => kind === 'creator' ? [creator] : [campaign],
    getSecurityOverview: async () => ({ profile: { status: 'active' }, mfa: { has_verified_totp: true, totp_factor_count: 1, totp_verified_factor_count: 1 }, authentication: { aal: 'aal2', session_registered: true, active_admin: true, verified_totp: true }, sessions: [], events: [], alerts: [], read_only: true, session_revocation_supported: false }),
    searchSupabaseAudit: async () => ({ rows: [auditRow], total: 1 }),
    setAdminRole: async () => undefined,
    checkDatabaseHealth: async () => ({ ok: true, status: 'ok', checkedAt: '2026-01-01T00:00:00Z', checks: { database: 'ok', schema: 'ok' }, missingSchemaItems: 0, pool: { totalCount: 1, idleCount: 1, waitingCount: 0, errorCount: 0 } }),
    assertAdminDatabaseTarget: () => undefined,
  };
  return { deps: { ...base, ...overrides }, calls };
}

function request(module, { method = 'GET', query = '', body, headers = {} } = {}) {
  const init = {
    method,
    headers: { authorization: 'Bearer synthetic-token', ...headers },
  };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request(`https://admin.example/api/admin/${module}${query ? `?${query}` : ''}`, init);
}

async function json(response) {
  return { response, body: await response.json() };
}

const modulePermissions = {
  overview: 'dashboard.view', creators: 'creators.review', campaigns: 'campaigns.review',
  collaborations: 'campaigns.read', brands: 'brands.read', agencies: 'crm.read', users: 'users.read',
  reports: 'moderation.read', analytics: 'analytics.read', admins: 'admins.read', security: 'security.read',
  audit: 'audit.read', notifications: 'notifications.manage', settings: 'site_config.read', health: 'dashboard.view',
};

test('permission false is a 403, while authorization RPC failures are backend-unavailable errors', () => {
  assert.throws(
    () => assertAdminPermissionRpcResult({ data: false, error: null }),
    (error: unknown) => error instanceof AdminApiError && error.status === 403 && error.code === 'admin_permission_denied',
  );
  assert.doesNotThrow(() => assertAdminPermissionRpcResult({ data: true, error: null }));
  assert.throws(
    () => assertAdminPermissionRpcResult({ data: null, error: { code: 'PGRST202', message: 'function not found' } }),
    (error: unknown) => error instanceof AdminApiError && error.status === 503 && error.code === 'admin_rpc_not_connected',
  );
  assert.throws(
    () => assertAdminPermissionRpcResult({ data: null, error: { code: 'ECONNRESET', message: 'socket hang up' } }),
    (error: unknown) => error instanceof AdminApiError && error.status === 503 && error.code === 'admin_authorization_backend_failed',
  );
  assert.throws(
    () => assertAdminPermissionRpcResult({ data: null, error: null }),
    (error: unknown) => error instanceof AdminApiError && error.status === 502 && error.code === 'admin_permission_response_invalid',
  );
});

test('conflicting browser and server targets fail before opening a database pool', () => {
  assert.throws(() => assertAdminDatabaseTarget({
    VERCEL_ENV: 'preview', NEXT_PUBLIC_VERCEL_ENV: 'production',
    DATABASE_URL: 'postgresql://unused@example.invalid/postgres',
  }), (error: unknown) => error instanceof AdminTargetError && error.code === 'database_target_not_allowed');
});

test('all fifteen navigation modules use their own permission and return a real response shape', async () => {
  const { deps, calls } = dependencies();
  for (const [module, permission] of Object.entries(modulePermissions)) {
    calls.length = 0;
    const { response, body } = await json(await handleAdminRequest(request(module), module, deps));
    assert.equal(response.status, 200, module);
    assert.equal(body.module, module, module);
    assert.ok(Array.isArray(body.rows), module);
    assert.ok(['ready', 'empty', 'unavailable'].includes(body.status), module);
    assert.deepEqual(calls[0], module === 'agencies' ? ['session', 'agencies'] : ['authorize', permission], module);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('x-robots-tag'), 'noindex');
  }
  const agencyResult = await json(await handleAdminRequest(request('agencies'), 'agencies', deps));
  assert.equal(agencyResult.response.status, 200);
  assert.equal(agencyResult.body.capability, 'connected');
  assert.equal(agencyResult.body.rows[0].agency_name, 'Synthetic Agency');
});

test('directory accepts roles.read as a fallback without hiding schema failures', async () => {
  const { deps, calls } = dependencies({
    requireAdminPermission: async (_request, permission) => {
      calls.push(['authorize', permission]);
      if (permission === 'admins.read') throw new AdminApiError(403, 'admin_permission_denied', 'Denied.');
      return context;
    },
  });
  const { response, body } = await json(await handleAdminRequest(request('admins'), 'admins', deps));
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [['authorize', 'admins.read'], ['authorize', 'roles.read']]);
  assert.equal(body.status, 'ready');

  const failed = dependencies({ requireAdminPermission: async () => { throw new AdminApiError(503, 'admin_schema_not_exposed', 'Schema unavailable.'); } });
  const result = await json(await handleAdminRequest(request('admins'), 'admins', failed.deps));
  assert.equal(result.response.status, 200);
  assert.equal(result.body.status, 'unavailable');
  assert.equal(result.body.code, 'admin_schema_not_exposed');
});

test('directory metadata gaps remain unavailable instead of a connected empty response', async () => {
  const { deps } = dependencies({
    getAdminDirectory: async () => ({ profiles: [], roles: [], assignments: [], invitations: [], capability_metadata_complete: false }),
  });
  const { response, body } = await json(await handleAdminRequest(request('admins'), 'admins', deps));
  assert.equal(response.status, 200);
  assert.equal(body.status, 'unavailable');
  assert.equal(body.capability, 'unavailable');
  assert.equal(body.code, 'admin_directory_capability_unknown');
});

test('configuration and schema failures stay capability states without hiding authorization denials', async () => {
  const mismatch = dependencies({ requireAdminPermission: async () => { throw new AdminApiError(503, 'admin_environment_mismatch', 'The admin browser and API environments do not match.'); } });
  const configuration = await json(await handleAdminRequest(request('brands'), 'brands', mismatch.deps));
  assert.equal(configuration.response.status, 200);
  assert.equal(configuration.body.status, 'unavailable');
  assert.equal(configuration.body.code, 'admin_environment_mismatch');

  const denied = dependencies({ requireAdminPermission: async () => { throw new AdminApiError(403, 'admin_permission_denied', 'Your admin role does not allow this operation.'); } });
  const permission = await json(await handleAdminRequest(request('brands'), 'brands', denied.deps));
  assert.equal(permission.response.status, 403);
  assert.equal(permission.body.code, 'admin_permission_denied');
});

test('Security status reflects returned events and alerts even when the session registry is empty', async () => {
  const { deps } = dependencies({ getSecurityOverview: async () => ({
    profile: { status: 'active' },
    mfa: { has_verified_totp: true, totp_factor_count: 1, totp_verified_factor_count: 1 },
    authentication: { aal: 'aal2', session_registered: true, active_admin: true, verified_totp: true },
    sessions: [], events: [{ id: 'event-1', event_type: 'synthetic.event' }], alerts: [], read_only: true,
  }) });
  const result = await json(await handleAdminRequest(request('security'), 'security', deps));
  assert.equal(result.body.status, 'ready');
  assert.deepEqual(result.body.rows, []);
  assert.equal(result.body.data.read_only, true);
  assert.equal(result.body.data.session_revocation_supported, false);
});

test('review is mutation-only and every supported mutation selects the operation permission', async () => {
  const { deps, calls } = dependencies();
  const getReview = await handleAdminRequest(request('review'), 'review', deps);
  assert.equal(getReview.status, 405);
  assert.equal((await getReview.json()).code, 'method_not_allowed');

  const validId = '11111111-1111-4111-8111-111111111111';
  const cases = [
    ['review', { action: 'decide', kind: 'creator', id: validId, decision: 'approve', reason: null }, 'creators.approve'],
    ['review', { action: 'decide', kind: 'creator', id: validId, decision: 'reject', reason: 'Incomplete' }, 'creators.review'],
    ['review', { action: 'decide', kind: 'campaign', id: validId, decision: 'approve', reason: null }, 'campaigns.publish'],
    ['review', { action: 'decide', kind: 'campaign', id: validId, decision: 'reject', reason: 'Expired' }, 'campaigns.review'],
    ['reports', { action: 'decide', id: validId, decision: 'resolve', note: 'Reviewed' }, 'moderation.act'],
    ['settings', { action: 'save', policy: { defaultExpiryDays: 45, maxExpiryDays: 180 } }, 'site_config.manage'],
    ['users', { action: 'revoke_sessions', id: validId }, 'users.manage'],
    ['admins', { action: 'set_role', userId: validId, role: 'admin', roleAction: 'grant', reason: 'Synthetic' }, 'roles.manage'],
  ];
  for (const [module, body, permission] of cases) {
    calls.length = 0;
    const { response } = await json(await handleAdminRequest(request(module, { method: 'POST', body }), module, deps));
    assert.equal(response.status, 200, module);
    assert.deepEqual(calls[0], ['authorize', permission], module);
  }
});

test('Security & MFA rejects writes without escalating to a session permission', async () => {
  const { deps, calls } = dependencies();
  const { response, body } = await json(await handleAdminRequest(request('security', {
    method: 'POST', body: { action: 'revoke_session', sessionId: '11111111-1111-4111-8111-111111111111', reason: 'Synthetic' },
  }), 'security', deps));
  assert.equal(response.status, 503);
  assert.equal(body.code, 'session_revocation_not_supported');
  assert.equal(body.status, 'unavailable');
  assert.deepEqual(calls[0], ['authorize', 'security.read']);
  assert.equal(calls.some(([name]) => name === 'revokeAdminSession'), false);
});

test('authorization failures stop before service calls and preserve their status', async () => {
  let serviceCalls = 0;
  const { deps } = dependencies({
    requireAdminPermission: async () => { throw new AdminApiError(403, 'aal2_required', 'Two-factor authentication is required.'); },
    listBrands: async () => { serviceCalls += 1; return []; },
  });
  const { response, body } = await json(await handleAdminRequest(request('brands'), 'brands', deps));
  assert.equal(response.status, 403);
  assert.equal(body.code, 'aal2_required');
  assert.equal(serviceCalls, 0);
});

test('CSV exports honor filters, escape cells, paginate from a nonzero offset, and redact audit payloads', async () => {
  const { deps } = dependencies({
    getAnalytics: async () => ({ series: [{ day: '2026-01-01', metric: 'creators, "new"', value: 2 }], totals: {}, range: { from: '2026-01-01', to: '2026-01-01' } }),
  });
  const analytics = await handleAdminRequest(request('analytics', { query: 'format=csv&from=2026-01-01&to=2026-01-02' }), 'analytics', deps);
  assert.equal(analytics.status, 200);
  assert.match(analytics.headers.get('content-type'), /text\/csv/);
  assert.match(await analytics.text(), /"creators, ""new"""/);

  const offsets = [];
  const { deps: auditDeps } = dependencies({
    searchSupabaseAudit: async (_context, input) => {
      offsets.push(input.offset);
      const rows = input.offset === 2 ? [auditRow, { ...auditRow, id: '2' }] : [{ ...auditRow, id: '3' }, { ...auditRow, id: '4' }];
      return { rows, total: 6 };
    },
  });
  const audit = await handleAdminRequest(request('audit', { query: 'format=csv&limit=2&offset=2&q=report' }), 'audit', auditDeps);
  assert.equal(audit.status, 200);
  assert.deepEqual(offsets, [2, 4]);
  const csv = await audit.text();
  assert.match(csv, /report\.resolve/);
  assert.doesNotMatch(csv, /must not be exported|secret/);
  assert.equal(csv.trim().split('\r\n').length, 5);
});

test('invalid modules, pagination, dates, JSON, and oversized bodies fail closed', async () => {
  const { deps, calls } = dependencies();
  assert.equal((await handleAdminRequest(request('not-a-module'), 'not-a-module', deps)).status, 404);
  for (const query of ['offset=nope', 'offset=-1', 'limit=0', 'from=2026-02-30']) {
    const response = await handleAdminRequest(request('audit', { query }), 'audit', deps);
    assert.equal(response.status, 400, query);
  }
  assert.equal((await handleAdminRequest(request('settings', { method: 'POST', body: '{bad json' }), 'settings', deps)).status, 400);
  assert.equal((await handleAdminRequest(request('settings', { method: 'POST', body: '[]' }), 'settings', deps)).status, 400);
  calls.length = 0;
  const oversized = JSON.stringify({ action: 'save', padding: 'x'.repeat(32_768) });
  const large = await handleAdminRequest(request('settings', { method: 'POST', body: oversized }), 'settings', deps);
  assert.equal(large.status, 413);
  assert.equal((await large.json()).code, 'request_too_large');
  const declared = await handleAdminRequest(request('settings', { method: 'POST', body: '{}', headers: { 'content-length': '32769' } }), 'settings', deps);
  assert.equal(declared.status, 413);
  assert.equal(calls.some(([name]) => name === 'authorize'), false);
  await assert.rejects(readAdminJson(request('settings', { method: 'POST', body: 'null' })), /JSON object/);
});

test('missing RPCs, missing app tables, target errors, and final 503s become explicit capability states', async () => {
  const missingRpc = dependencies({ getAdminDirectory: async () => { throw new AdminApiError(503, 'admin_rpc_not_connected', 'Preview admin RPC is not connected.'); } });
  const admins = await json(await handleAdminRequest(request('admins'), 'admins', missingRpc.deps));
  assert.equal(admins.response.status, 200);
  assert.equal(admins.body.status, 'unavailable');
  assert.equal(admins.body.code, 'admin_rpc_not_connected');

  const missingTable = dependencies({ listBrands: async () => { throw Object.assign(new Error('relation public.brands does not exist'), { code: '42P01' }); } });
  const brands = await json(await handleAdminRequest(request('brands'), 'brands', missingTable.deps));
  assert.equal(brands.response.status, 200);
  assert.equal(brands.body.code, 'database_schema_not_connected');
  assert.doesNotMatch(brands.body.message, /public\.brands/);

  const partialOverview = dependencies({ getAnalytics: async () => { throw Object.assign(new Error('relation public.campaigns does not exist'), { code: '42P01' }); } });
  const overview = await json(await handleAdminRequest(request('overview'), 'overview', partialOverview.deps));
  assert.equal(overview.response.status, 200);
  assert.equal(overview.body.capability, 'partial');
  assert.equal(overview.body.data.app.status, 'unavailable');
  assert.equal(overview.body.data.marketplace.status, 'ready');

  const target = dependencies({ getSettings: async () => { throw new AdminTargetError('database_not_configured', 'Database is not configured.'); } });
  const health = await json(await handleAdminRequest(request('settings'), 'settings', target.deps));
  assert.equal(health.response.status, 200);
  assert.equal(health.body.code, 'database_not_configured');

  const mutation = dependencies({ saveSettings: async () => { throw new AdminTargetError('database_target_not_allowed', 'Target is not allowed.'); } });
  const save = await json(await handleAdminRequest(request('settings', { method: 'POST', body: { action: 'save', policy: {} } }), 'settings', mutation.deps));
  assert.equal(save.response.status, 503);
  assert.equal(save.body.code, 'database_target_not_allowed');

  const retry = dependencies();
  const notification = await json(await handleAdminRequest(request('notifications', { method: 'POST', body: { action: 'retry' } }), 'notifications', retry.deps));
  assert.equal(notification.response.status, 503);
  assert.equal(notification.body.code, 'notification_retry_not_supported');

  const unexpected = dependencies({ listBrands: async () => { throw new Error('sensitive database detail'); } });
  const failure = await json(await handleAdminRequest(request('brands'), 'brands', unexpected.deps));
  assert.equal(failure.response.status, 500);
  assert.equal(failure.body.code, 'admin_operation_failed');
  assert.doesNotMatch(failure.body.error, /sensitive database detail/);
});

test('Preview health reports the real admin RPC state separately from database health', async () => {
  const { deps } = dependencies();
  const { body } = await json(await handleAdminRequest(request('health'), 'health', deps));
  assert.equal(body.data.ok, true);
  assert.equal(body.data.rest.state, 'ok');
  assert.equal(body.data.rest.schema, 'exposed');
  assert.equal(body.data.rest.rpc, 'available');
  assert.equal(body.data.rest.authorization, 'allowed');
});

test('Preview health distinguishes schema and RPC availability failures', async () => {
  for (const [code, state, schema, rpc] of [
    ['PGRST106', 'schema_not_exposed', 'not_exposed', 'unknown'],
    ['PGRST202', 'rpc_unavailable', 'exposed', 'unavailable'],
  ]) {
    const error = { code, message: code === 'PGRST106' ? 'The schema must be one of public' : 'Could not find the function in the schema cache' };
    const probe = classifyAdminRestProbe({ error });
    const healthContext = {
      ...context,
      authorizationProbe: probe,
      client: { ...context.client, schema: () => ({ rpc: async () => ({ data: null, error }) }) },
    };
    const { deps } = dependencies({ requireAdminPermission: async () => healthContext });
    const { body } = await json(await handleAdminRequest(request('health'), 'health', deps));
    assert.equal(body.data.ok, false);
    assert.equal(body.data.rest.state, state);
    assert.equal(body.data.rest.schema, schema);
    assert.equal(body.data.rest.rpc, rpc);
    assert.equal(body.data.authorization.state, state);
    assert.doesNotMatch(JSON.stringify(body), /schema must be one of|Could not find the function/);
  }
});

test('Preview health still probes REST when the app database is not configured', async () => {
  let databaseCalls = 0;
  let restCalls = 0;
  const healthContext = {
    ...context,
    client: { ...context.client, schema: () => ({ rpc: async () => { restCalls += 1; return { data: true, error: null }; } }) },
  };
  const { deps } = dependencies({
    requireAdminPermission: async () => healthContext,
    assertAdminDatabaseTarget: () => { throw new AdminTargetError('database_not_configured', 'missing'); },
    checkDatabaseHealth: async () => { databaseCalls += 1; return { ok: true }; },
  });
  const { body } = await json(await handleAdminRequest(request('health'), 'health', deps));
  assert.equal(databaseCalls, 0);
  assert.equal(restCalls, 1);
  assert.equal(body.data.ok, false);
  assert.equal(body.data.rest.state, 'ok');
  assert.equal(body.data.database.ok, false);
});

test('a wrong database target prevents both database and REST health probes', async () => {
  let databaseCalls = 0;
  let restCalls = 0;
  const healthContext = {
    ...context,
    client: { ...context.client, schema: () => ({ rpc: async () => { restCalls += 1; return { data: true, error: null }; } }) },
  };
  const { deps } = dependencies({
    requireAdminPermission: async () => healthContext,
    assertAdminDatabaseTarget: () => { throw new AdminTargetError('database_target_not_allowed', 'wrong target'); },
    checkDatabaseHealth: async () => { databaseCalls += 1; return { ok: true }; },
  });
  const { body } = await json(await handleAdminRequest(request('health'), 'health', deps));
  assert.equal(databaseCalls, 0);
  assert.equal(restCalls, 0);
  assert.equal(body.code, 'database_target_not_allowed');
  assert.equal(body.status, 'unavailable');
});

test('Production retains its existing public bootstrap health probe contract', async () => {
  const productionContext = {
    ...context,
    production: true,
    client: { ...context.client, schema: () => ({ rpc: async () => ({ data: false, error: null }) }) },
  };
  const { deps } = dependencies({ requireAdminPermission: async () => productionContext });
  const { body } = await json(await handleAdminRequest(request('health'), 'health', deps));
  assert.equal(body.data.ok, true);
  assert.equal(body.data.rest.ok, true);
  assert.equal(body.data.rest.state, undefined);
});

test('agency routes use secure session authorization and never platform RBAC', async () => {
  const { deps, calls } = dependencies();
  const directory = await json(await handleAdminRequest(request('agencies', {
    query: 'q=North&status=active&verification=pending&sort=name_asc&from=2027-01-01&to=2027-01-31&limit=10&offset=20',
  }), 'agencies', deps));
  assert.equal(directory.response.status, 200);
  assert.equal(directory.body.pagination.page, 3);
  assert.equal(directory.body.pagination.pageSize, 10);
  assert.deepEqual(calls[0], ['session', 'agencies']);
  assert.equal(calls.some(([name]) => name === 'authorize'), false);

  calls.length = 0;
  const mutation = await json(await handleAdminRequest(request('agencies', {
    method: 'POST', body: { action: 'update', payload: { agencyId: '11111111-1111-4111-8111-111111111111', city: 'Gaya' } },
  }), 'agencies', deps));
  assert.equal(mutation.response.status, 200);
  assert.equal(mutation.body.ok, true);
  assert.deepEqual(calls, [['session', 'agencies']]);

  let serviceCalls = 0;
  const denied = dependencies({
    requireAdminSession: async () => { throw new AdminApiError(403, 'aal2_required', 'Two-factor authentication is required.'); },
    getAgencyDirectory: async () => { serviceCalls += 1; throw new Error('must not run'); },
  });
  const deniedResult = await json(await handleAdminRequest(request('agencies'), 'agencies', denied.deps));
  assert.equal(deniedResult.response.status, 403);
  assert.equal(serviceCalls, 0);
});

test('agency Production reads and writes reach the connected services through secure session authorization', async () => {
  let serviceCalls = 0;
  const productionContext = { ...context, production: true };
  const productionSessionCalls: string[] = [];
  const { deps } = dependencies({
    requireAdminSession: async () => { productionSessionCalls.push('agencies'); return productionContext; },
    getAgencyDirectory: async () => {
      serviceCalls += 1;
      return {
        rows: [{ id: 'agency-prod-1', agency_name: 'Production Agency', account_status: 'active' }],
        total: 1,
        metrics: { total_agencies: 1, active_agencies: 1, pending_verification: 0, verified_agencies: 0, suspended_agencies: 0, total_members: 1, managed_brands: 0, managed_creators: 0, active_campaigns: 0 },
        capabilities: { create: true, update: true, verify: false, suspend: false, delete: false, members_read: true, members_manage: false, relationships_read: true, relationships_manage: false, audit_read: true, moderate: false, ownership_transfer: false, documents_read: true, documents_manage: false, settings_manage: false },
        page: 1, page_size: 20, total_pages: 1,
      };
    },
    mutateAgency: async () => { serviceCalls += 1; return { id: 'agency-prod-1', updated: true }; },
  });
  const read = await json(await handleAdminRequest(request('agencies'), 'agencies', deps));
  assert.equal(read.response.status, 200);
  assert.equal(read.body.capability, 'connected');
  assert.equal(read.body.rows[0].agency_name, 'Production Agency');
  const write = await json(await handleAdminRequest(request('agencies', {
    method: 'POST', body: { action: 'update', payload: { agencyId: '11111111-1111-4111-8111-111111111111', city: 'Gaya' } },
  }), 'agencies', deps));
  assert.equal(write.response.status, 200);
  assert.equal(write.body.ok, true);
  assert.equal(serviceCalls, 2);
  assert.deepEqual(productionSessionCalls, ['agencies', 'agencies']);
});
