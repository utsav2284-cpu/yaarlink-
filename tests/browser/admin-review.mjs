// Isolated browser integration for the real admin dashboard. Auth, RPC, and
// same-origin admin API traffic is mocked; no real data is connected or changed.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const address = process.env.ADMIN_BROWSER_TEST_URL ?? 'http://127.0.0.1:3018';
const origin = new URL(address);
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password) throw new Error('Browser test requires an isolated local server');
if (!process.env.BROWSER_EXECUTABLE_PATH) throw new Error('Set BROWSER_EXECUTABLE_PATH to a local Chromium executable');

const base64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
const jwt = (aal) => `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: '11111111-1111-4111-8111-111111111111', exp: now() + 3600, iat: now(), aal, session_id: '22222222-2222-4222-8222-222222222222', amr: [{ method: 'totp', timestamp: now() }] })}.c2lnbmF0dXJl`;
const user = {
  id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated',
  email: 'synthetic@example.invalid', email_confirmed_at: '2026-01-01T00:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z',
  factors: [{ id: '33333333-3333-4333-8333-333333333333', factor_type: 'totp', status: 'verified' }],
};
const session = { access_token: jwt('aal2'), refresh_token: 'synthetic-refresh', token_type: 'bearer', expires_in: 3600, expires_at: now() + 3600, user };
const creators = [
  { id: '11111111-1111-4111-8111-111111111111', display_name: 'Asha Example', status: 'pending', verification_status: 'unverified', platform: 'Instagram', category: 'Fashion', followers: 1200, location: 'Gaya', profile_url: 'https://example.invalid/asha', bio: 'Mock creator profile', created_at: '2026-01-01T00:00:00Z' },
  { id: '44444444-4444-4111-8111-111111111111', display_name: 'Ravi Example', status: 'approved', verification_status: 'verified', platform: 'YouTube', category: 'Food', followers: 800, location: 'Patna', created_at: '2026-01-02T00:00:00Z' },
  { id: '55555555-5555-4111-8111-111111111111', display_name: 'Meera Example', status: 'pending', verification_status: 'unverified', platform: 'Instagram', category: 'Travel', followers: 500, location: 'Delhi', created_at: '2026-01-03T00:00:00Z' },
];
const campaigns = [
  { id: '66666666-6666-4111-8111-111111111111', title: 'Spring Campaign Example', status: 'pending', business_name: 'North Example', category: 'Retail', description: 'Mock campaign brief', budget: 25000, expires_at: '2027-01-01T00:00:00Z', created_at: '2026-01-01T00:00:00Z' },
  { id: '77777777-7777-4111-8111-111111111111', title: 'Winter Campaign Example', status: 'open', business_name: 'South Example', category: 'Retail', description: 'Mock open campaign', budget: 15000, expires_at: '2027-02-01T00:00:00Z', created_at: '2026-01-02T00:00:00Z' },
];
const decisions = [];
const aal1Session = { ...session, access_token: jwt('aal1') };
let failRegistration = false;
let registrationRequests = 0;
let queueRequests = 0;
let moduleBehavior = 'ready';
const exportRequests = [];
const moduleFixtures = {
  collaborations: { module: 'collaborations', status: 'ready', capability: 'connected', rows: [{ id: 'application-1', campaign_title: 'Spring Example', creator_name: 'Asha Example', status: 'applied', quote_amount: 1200, proposed_timeline: '2 weeks' }], data: {} },
  brands: { module: 'brands', status: 'ready', capability: 'connected', rows: [{ id: 'brand-1', name: 'North Example', owner_email: 'owner@example.invalid', status: 'active', created_at: '2026-01-01T00:00:00Z' }], data: {} },
  agencies: { module: 'agencies', status: 'unavailable', capability: 'unavailable', code: 'agency_schema_not_available', message: 'Agency relationships need a dedicated schema.', rows: [] },
  users: { module: 'users', status: 'ready', capability: 'connected', rows: [{ id: '55555555-5555-4555-8555-555555555555', name: 'Synthetic User', email: 'user@example.invalid', role: 'creator', active_sessions: 1 }], data: { session_revocation_supported: true } },
  reports: { module: 'reports', status: 'ready', capability: 'connected', rows: [{ id: 'report-1', target_title: 'Asha Example', reason: 'spam', status: 'open', created_at: '2026-01-01T00:00:00Z' }], data: { history: [] } },
  analytics: { module: 'analytics', status: 'ready', capability: 'connected', rows: [{ day: '2026-01-01', metric: 'creators', value: 2 }], summary: [{ label: 'Creators', value: 2 }], data: { export_supported: true } },
  admins: { module: 'admins', status: 'ready', capability: 'connected', rows: [{ auth_user_id: '11111111-1111-4111-8111-111111111111', display_name: 'Synthetic Admin', status: 'active' }], data: { profiles: [{ auth_user_id: '11111111-1111-4111-8111-111111111111', display_name: 'Synthetic Admin', status: 'active', is_owner: true }], roles: [], assignments: [], invitations: [], invitations_supported: false, role_writes_supported: false } },
  security: { module: 'security', status: 'ready', capability: 'connected', rows: [], data: { profile: { status: 'active', display_name: 'Synthetic Admin' }, mfa: { has_verified_totp: true, totp_factor_count: 1, totp_verified_factor_count: 1 }, authentication: { aal: 'aal2', session_registered: true, active_admin: true, verified_totp: true }, sessions: [], events: [], alerts: [], read_only: true, session_revocation_supported: false } },
  audit: { module: 'audit', status: 'ready', capability: 'connected', rows: [{ id: '1', occurred_at: '2026-01-01T00:00:00Z', action: 'report.resolve', resource_type: 'report', resource_id: 'report-1', outcome: 'success' }], pagination: { page: 1, pageSize: 50, total: 1, totalPages: 1 }, data: {} },
  notifications: { module: 'notifications', status: 'ready', capability: 'connected', rows: [{ id: 'notification-1', campaign_title: 'Spring Example', kind: 'application', application_status: 'applied', created_at: '2026-01-01T00:00:00Z' }], data: { delivery_retry_supported: false } },
  settings: { module: 'settings', status: 'ready', capability: 'connected', rows: [], data: { policy: { defaultExpiryDays: 45, maxExpiryDays: 180 }, updated_at: null } },
  health: { module: 'health', status: 'ready', capability: 'connected', rows: [], data: { ok: true, database: { ok: true, checkedAt: '2026-01-01T00:00:00Z', checks: { database: 'ok', schema: 'ok' }, missingSchemaItems: 0, pool: { totalCount: 1, idleCount: 1, waitingCount: 0, errorCount: 0 } }, auth: { ok: true, checkedAt: '2026-01-01T00:00:00Z' }, rest: { ok: true, checkedAt: '2026-01-01T00:00:00Z' } } },
};
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on('pageerror', (error) => console.error('Browser page error:', error.message));
  await page.addInitScript(({ origin, storedSession, aal1StoredSession }) => {
    if (location.origin !== origin) return;
    const storageKey = 'sb-qwngmsedyepghskoagaj-auth-token';
    const requestedScenario = new URLSearchParams(location.search).get('scenario');
    if (requestedScenario) sessionStorage.setItem('admin-browser-scenario', requestedScenario);
    const scenario = sessionStorage.getItem('admin-browser-scenario') ?? 'aal2';
    if (location.pathname === '/admin/login' || scenario === 'logged-out') {
      localStorage.removeItem(storageKey);
      localStorage.removeItem('supabase.auth.token');
      return;
    }
    const selectedSession = scenario === 'aal1' ? aal1StoredSession : storedSession;
    localStorage.setItem(storageKey, JSON.stringify(selectedSession));
    localStorage.setItem('supabase.auth.token', JSON.stringify(selectedSession));
  }, { origin: origin.origin, storedSession: session, aal1StoredSession: aal1Session });
  await page.route('https://**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname !== 'qwngmsedyepghskoagaj.supabase.co') return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS', 'access-control-allow-headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const path = url.pathname;
    let result = null;
    let status = 200;
    if (path === '/auth/v1/user' && request.method() === 'GET') result = user;
    else if (path === '/auth/v1/logout') { status = 204; }
    else if (path === '/auth/v1/token') result = session;
    else if (path === '/rest/v1/rpc/register_my_session') {
      registrationRequests += 1;
      if (failRegistration) { status = 403; result = { message: 'synthetic registration denial' }; }
      else result = null;
    }
    else {
      status = 400;
      result = { message: `Unmocked request: ${request.method()} ${url.pathname}` };
    }
    return route.fulfill({ status, headers: { ...headers, 'content-type': 'application/json' }, json: result });
  });

  await page.route('**/api/admin/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const moduleName = url.pathname.split('/').at(-1);
    if (moduleName === 'review' && request.method() === 'POST') {
      const body = request.postDataJSON();
      decisions.push(body);
      const rows = body.kind === 'creator' ? creators : campaigns;
      const row = rows.find((item) => item.id === body.id);
      if (!row || row.status !== 'pending' || (body.decision === 'reject' && !String(body.reason ?? '').trim())) {
        return route.fulfill({ status: 400, json: { error: 'invalid mocked transition' } });
      }
      row.status = body.decision === 'approve' ? (body.kind === 'creator' ? 'approved' : 'open') : 'rejected';
      return route.fulfill({ json: { ok: true, message: 'Review saved in the selected marketplace database.' } });
    }
    if ((moduleName === 'creators' || moduleName === 'campaigns') && request.method() === 'GET') {
      queueRequests += 1;
      const rows = moduleName === 'creators' ? creators : campaigns;
      return route.fulfill({ json: { module: moduleName, status: rows.length ? 'ready' : 'empty', capability: 'connected', rows, data: { queueLimit: 200 } } });
    }
    if (moduleName === 'overview' && request.method() === 'GET') {
      return route.fulfill({ json: {
        module: 'overview', status: 'ready', capability: 'partial', rows: [], summary: [],
        data: { marketplace: { status: 'ready', capability: 'connected', creators, campaigns }, app: { status: 'unavailable', capability: 'unavailable' }, range: { from: '2026-01-01', to: '2026-12-31' } },
      } });
    }
    if (moduleBehavior === 'mutation-503' && request.method() !== 'GET') {
      return route.fulfill({ status: 503, json: { error: 'Synthetic unavailable', code: 'database_not_configured' } });
    }
    if ((moduleName === 'analytics' || moduleName === 'audit') && url.searchParams.get('format') === 'csv') {
      exportRequests.push(`${moduleName}:${url.search}`);
      const csv = moduleName === 'analytics'
        ? ['day,metric,value', '2026-01-01,creators,2'].join('\r\n')
        : ['id,occurred_at,actor_user_id,action,resource_type,resource_id,outcome,source', '1,2026-01-01T00:00:00Z,admin,report.resolve,report,report-1,success,preview'].join('\r\n');
      return route.fulfill({ status: 200, headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="yaarlink-${moduleName}.csv"` }, body: csv });
    }
    if (moduleFixtures[moduleName]) {
      if (moduleBehavior === 'slow') await new Promise((resolve) => setTimeout(resolve, 750));
      if (moduleBehavior === 'error') return route.fulfill({ status: 500, json: { error: 'Synthetic module failure', code: 'synthetic_error' } });
      const fixture = moduleBehavior === 'empty' ? { ...moduleFixtures[moduleName], status: 'empty', rows: [] } : moduleFixtures[moduleName];
      return route.fulfill({ json: fixture });
    }
    return route.fulfill({ status: 404, json: { error: `Unmocked admin API: ${request.method()} ${url.pathname}` } });
  });

  await page.goto(`${origin.origin}/admin`);
  try {
    await page.getByRole('heading', { name: 'Operations overview', exact: true }).waitFor({ timeout: 10000 });
  } catch (error) {
    console.error('Admin page text:', await page.locator('body').innerText());
    console.error('Admin page state:', await page.evaluate(() => ({ readyState: document.readyState, scripts: document.scripts.length, storage: Object.keys(localStorage), href: location.href })));
    throw error;
  }
  assert.equal(await page.getByText('Thoughtful review', { exact: false }).count() > 0, true);
  assert.equal(await page.getByRole('button', { name: 'Brands', exact: true }).count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Users', exact: true }).count(), 1);
  assert.equal(await page.locator('.sidebar-rail').isVisible(), false);
  assert.equal(await page.locator('.sidebar-mobile-launcher').isVisible(), false);
  assert.equal(await page.locator('.site-content > footer').isVisible(), false);

  await page.getByRole('button', { name: 'Creators', exact: true }).click();
  await page.getByRole('heading', { name: 'Creator review', exact: true }).waitFor();
  assert.equal(await page.getByText('Asha Example', { exact: true }).count() > 0, true);
  await page.getByRole('tab', { name: /Pending/ }).click();
  assert.equal(await page.getByText('Ravi Example', { exact: true }).count(), 0);
  await page.getByRole('tab', { name: /All records/ }).click();
  await page.getByRole('searchbox', { name: 'Search creators' }).fill('Food');
  assert.equal(await page.getByText('Asha Example', { exact: true }).count(), 0);
  assert.equal(await page.getByText('Ravi Example', { exact: true }).count() > 0, true);
  await page.getByRole('button', { name: 'Reset filters' }).click();

  await page.getByRole('button', { name: 'View and review Asha Example', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'reason is mandatory' }).waitFor();
  await page.locator('textarea').fill('Mock rejection reason');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.getByRole('dialog').filter({ hasText: 'Reject creator?' }).waitFor();
  await page.getByRole('button', { name: 'Confirm rejection', exact: true }).click();
  await page.getByText(/Review saved in the selected marketplace database/).waitFor();
  assert.equal(decisions.at(-1).kind, 'creator');
  assert.equal(decisions.at(-1).decision, 'reject');
  assert.equal(decisions.at(-1).reason, 'Mock rejection reason');

  await page.getByRole('button', { name: 'Campaigns', exact: true }).click();
  await page.getByRole('heading', { name: 'Campaign review', exact: true }).waitFor();
  await page.getByRole('button', { name: 'View and review Spring Campaign Example', exact: true }).click();
  await page.getByRole('button', { name: 'Approve & publish campaign', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm approval', exact: true }).click();
  await page.getByText(/Review saved in the selected marketplace database/).waitFor();
  assert.equal(decisions.at(-1).kind, 'campaign');
  assert.equal(decisions.at(-1).decision, 'approve');
  assert.equal(decisions.at(-1).reason, null);

  const queuesBeforeLoggedOut = queueRequests;
  const registrationsBeforeLoggedOut = registrationRequests;
  await page.goto(`${origin.origin}/admin?scenario=logged-out`);
  await page.waitForURL((url) => url.pathname === '/admin/login');
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  assert.equal(queueRequests, queuesBeforeLoggedOut);
  assert.equal(registrationRequests, registrationsBeforeLoggedOut);

  const queuesBeforeAal1 = queueRequests;
  const registrationsBeforeAal1 = registrationRequests;
  await page.goto(`${origin.origin}/admin?scenario=aal1`);
  await page.waitForURL((url) => url.pathname === '/admin/mfa');
  await page.getByRole('heading', { name: 'Two-factor authentication', exact: true }).waitFor();
  assert.equal(queueRequests, queuesBeforeAal1);
  assert.equal(registrationRequests, registrationsBeforeAal1);

  failRegistration = true;
  const queuesBeforeFailedRegistration = queueRequests;
  await page.goto(`${origin.origin}/admin?scenario=registration-failed`);
  await page.getByRole('alert').filter({ hasText: 'Unable to register this admin session. Access remains denied; contact an administrator.' }).waitFor();
  assert.equal(queueRequests, queuesBeforeFailedRegistration);
  const registrationsBeforeRetry = registrationRequests;
  const retryRegistration = page.waitForResponse((response) => response.url().includes('/rest/v1/rpc/register_my_session') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Retry secure session', exact: true }).click();
  await retryRegistration;
  await page.getByRole('alert').filter({ hasText: 'Unable to register this admin session. Access remains denied; contact an administrator.' }).waitFor();
  assert.equal(registrationRequests, registrationsBeforeRetry + 1);
  assert.equal(queueRequests, queuesBeforeFailedRegistration);

  failRegistration = false;
  const queuesBeforeSuccessfulRetry = queueRequests;
  const successfulRetryRegistration = page.waitForResponse((response) => response.url().includes('/rest/v1/rpc/register_my_session') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Retry secure session', exact: true }).click();
  await successfulRetryRegistration;
  await page.getByRole('heading', { name: 'Operations overview', exact: true }).waitFor();
  assert.equal(queueRequests, queuesBeforeSuccessfulRetry + 2);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin.origin}/admin?scenario=aal2`);
  await page.getByRole('heading', { name: 'Operations overview', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Open admin navigation' }).click();
  await page.getByRole('button', { name: 'Campaigns', exact: true }).click();
  await page.getByRole('heading', { name: 'Campaign review', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'View and review Spring Campaign Example', exact: true }).isVisible(), true);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `mobile horizontal overflow: ${overflow}px`);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin.origin}/admin?scenario=aal2`);
  await page.getByRole('heading', { name: 'Operations overview', exact: true }).waitFor();
  const openModule = async (label, heading) => {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.getByRole('heading', { name: heading, exact: true }).first().waitFor();
  };

  moduleBehavior = 'slow';
  await page.getByRole('button', { name: 'Brands', exact: true }).click();
  await page.getByLabel('Loading marketplace queues').waitFor();
  moduleBehavior = 'ready';
  await page.getByRole('heading', { name: 'Brand directory', exact: true }).waitFor();
  await page.getByText('North Example', { exact: true }).first().waitFor();

  moduleBehavior = 'error';
  await openModule('Users', 'User accounts');
  await page.getByText('Module could not be loaded', { exact: true }).waitFor();
  moduleBehavior = 'ready';
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByText('Synthetic User', { exact: true }).first().waitFor();

  moduleBehavior = 'empty';
  await openModule('Brands', 'Brand directory');
  await page.getByText('No records in this view', { exact: true }).waitFor();
  moduleBehavior = 'ready';
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await page.getByText('North Example', { exact: true }).first().waitFor();

  const modules = [
    ['Overview', 'Operations overview'], ['Creators', 'Creator review'], ['Campaigns', 'Campaign review'],
    ['Collaborations & Deals', 'Collaborations & deals'], ['Brands', 'Brand directory'], ['Agency Management', 'Agency management'],
    ['Users', 'User accounts'], ['Reports & Moderation', 'Reports & moderation'], ['Analytics', 'Marketplace analytics'],
    ['Admin & Roles', 'Administrators & roles'], ['Security & MFA', 'Security & MFA'], ['Audit Logs', 'Audit logs'],
    ['Notifications', 'Notification history'], ['Settings', 'Platform settings'], ['System Health', 'System health'],
  ];
  for (const [label, heading] of modules) {
    moduleBehavior = 'ready';
    await openModule(label, heading);
  }
  await openModule('Security & MFA', 'Security & MFA');
  assert.equal(await page.getByRole('button', { name: /Revoke session/ }).count(), 0);
  assert.equal(await page.getByText('Current session registered', { exact: false }).count() > 0, true);
  await openModule('Agency Management', 'Agency management');
  await page.getByText('Capability not available', { exact: true }).waitFor();

  await openModule('Analytics', 'Marketplace analytics');
  const analyticsDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  assert.equal((await analyticsDownload).suggestedFilename(), 'yaarlink-analytics.csv');
  await openModule('Audit Logs', 'Audit logs');
  const auditDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  assert.equal((await auditDownload).suggestedFilename(), 'yaarlink-audit.csv');
  assert.equal(exportRequests.length, 2);

  await openModule('Settings', 'Platform settings');
  moduleBehavior = 'mutation-503';
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Synthetic unavailable' }).first().waitFor();
  moduleBehavior = 'ready';
  console.log('PASS real admin UI: auth gates, all 15 modules, loading/error/empty states, exports, 503 handling, review decisions, and mobile navigation (mocked isolated services)');
} finally {
  await browser.close();
}
