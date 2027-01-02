import assert from 'node:assert/strict';
import test from 'node:test';
import { sendAgencyInvitationEmail } from '../backend/email.ts';

test('agency invitation email uses configured Resend delivery and escapes dynamic HTML', async () => {
  const previous = {
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.EMAIL_FROM,
    baseUrl: process.env.RESEND_API_BASE_URL,
  };
  const previousFetch = globalThis.fetch;
  let request = null;
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.EMAIL_FROM = 'YaarLink <no-reply@theyaar.com>';
  process.env.RESEND_API_BASE_URL = 'https://api.resend.test';
  globalThis.fetch = async (input, init) => {
    request = { url: String(input), body: JSON.parse(String(init?.body)) };
    return new Response(JSON.stringify({ id: 'email_test_id' }), { status: 200 });
  };
  try {
    await sendAgencyInvitationEmail({
      to: 'member@example.test',
      agencyName: '<Agency & Co>',
      role: 'account_manager',
      invitationUrl: 'https://www.theyaar.com/admin/agency-invitation?id=123#token=not-a-real-secret',
    });
    assert.equal(request?.url, 'https://api.resend.test/emails');
    assert.deepEqual(request?.body.to, ['member@example.test']);
    assert.match(String(request?.body.subject), /YaarLink/);
    assert.match(String(request?.body.html), /&lt;Agency &amp; Co&gt;/);
    assert.match(String(request?.body.text), /account manager/);
    assert.match(String(request?.body.text), /#token=/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previous.apiKey === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = previous.apiKey;
    if (previous.from === undefined) delete process.env.EMAIL_FROM; else process.env.EMAIL_FROM = previous.from;
    if (previous.baseUrl === undefined) delete process.env.RESEND_API_BASE_URL; else process.env.RESEND_API_BASE_URL = previous.baseUrl;
  }
});
