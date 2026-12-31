// Isolated browser integration for the real admin dashboard. All Auth and RPC
// traffic is mocked; this never connects to Production or changes real data.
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
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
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
    else if (path === '/rest/v1/rpc/marketplace_review_queue') {
      queueRequests += 1;
      const body = request.postDataJSON();
      result = body.p_kind === 'creator' ? creators : campaigns;
    } else if (path === '/rest/v1/rpc/marketplace_review_decision') {
      const body = request.postDataJSON();
      decisions.push(body);
      const rows = body.p_kind === 'creator' ? creators : campaigns;
      const row = rows.find((item) => item.id === body.p_id);
      if (!row || row.status !== 'pending' || (body.p_action === 'reject' && !String(body.p_reason ?? '').trim())) {
        status = 400;
        result = { message: 'invalid mocked transition' };
      } else {
        row.status = body.p_action === 'approve' ? (body.p_kind === 'creator' ? 'approved' : 'open') : 'rejected';
        result = null;
      }
    } else {
      status = 400;
      result = { message: `Unmocked request: ${request.method()} ${url.pathname}` };
    }
    return route.fulfill({ status, headers: { ...headers, 'content-type': 'application/json' }, json: result });
  });

  await page.goto(`${origin.origin}/admin`);
  await page.getByText('Creator records', { exact: true }).waitFor();
  assert.match(await page.locator('h1').first().innerText(), /Thoughtful review/);
  assert.equal(await page.getByRole('button', { name: 'Brands', exact: true }).count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Users', exact: true }).count(), 0);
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
  assert.equal(decisions.at(-1).p_kind, 'creator');
  assert.equal(decisions.at(-1).p_action, 'reject');
  assert.equal(decisions.at(-1).p_reason, 'Mock rejection reason');

  await page.getByRole('button', { name: 'Campaigns', exact: true }).click();
  await page.getByRole('heading', { name: 'Campaign review', exact: true }).waitFor();
  await page.getByRole('button', { name: 'View and review Spring Campaign Example', exact: true }).click();
  await page.getByRole('button', { name: 'Approve & publish campaign', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm approval', exact: true }).click();
  await page.getByText(/Review saved in the selected marketplace database/).waitFor();
  assert.equal(decisions.at(-1).p_kind, 'campaign');
  assert.equal(decisions.at(-1).p_action, 'approve');
  assert.equal(decisions.at(-1).p_reason, null);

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
  await page.getByText('Creator records', { exact: true }).waitFor();
  assert.equal(queueRequests, queuesBeforeSuccessfulRetry + 2);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin.origin}/admin?scenario=aal2`);
  await page.getByText('Creator records', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Open admin navigation' }).click();
  await page.getByRole('button', { name: 'Campaigns', exact: true }).click();
  await page.getByRole('heading', { name: 'Campaign review', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'View and review Spring Campaign Example', exact: true }).isVisible(), true);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `mobile horizontal overflow: ${overflow}px`);
  console.log('PASS real admin UI: auth gates, queue rendering, filters, rejection, approval, and mobile navigation (mocked isolated RPCs)');
} finally {
  await browser.close();
}
