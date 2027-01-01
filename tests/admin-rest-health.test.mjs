import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyAdminRestProbe } from '../backend/admin-rest-health.ts';

test('REST health distinguishes schema exposure, RPC availability, and authorization', () => {
  assert.deepEqual(classifyAdminRestProbe({ data: true, error: null }), {
    ok: true, state: 'ok', schema: 'exposed', rpc: 'available', authorization: 'allowed', error: null, errorCode: null,
  });
  const schema = classifyAdminRestProbe({ error: { code: 'PGRST106', message: 'The schema must be one of public, graphql_public' } });
  assert.equal(schema.state, 'schema_not_exposed');
  assert.equal(schema.schema, 'not_exposed');
  const rpc = classifyAdminRestProbe({ error: { code: 'PGRST202', message: 'Could not find the admin.has_permission() function in the schema cache' } });
  assert.equal(rpc.state, 'rpc_unavailable');
  assert.equal(rpc.schema, 'exposed');
  assert.equal(rpc.rpc, 'unavailable');
  const denied = classifyAdminRestProbe({ error: { code: '42501', message: 'permission denied for function has_permission' } });
  assert.equal(denied.state, 'authorization_denied');
  assert.equal(denied.authorization, 'denied');
  assert.equal(classifyAdminRestProbe({ data: false, error: null }).state, 'authorization_denied');
});

test('REST health does not mislabel JWT, transport, or malformed responses', () => {
  assert.equal(classifyAdminRestProbe({ error: { code: 'PGRST301', message: 'Provided JWT could not be decoded' } }).state, 'authentication_failed');
  assert.equal(classifyAdminRestProbe({ error: new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } }) }).state, 'transport_unavailable');
  assert.equal(classifyAdminRestProbe({ error: { message: 'Request failed', cause: { code: 'ECONNRESET' } } }).state, 'transport_unavailable');
  assert.equal(classifyAdminRestProbe({ error: { code: 'P0001', message: 'sensitive database detail' } }).errorCode, 'P0001');
  assert.equal(classifyAdminRestProbe({ data: 'true', error: null }).state, 'invalid_response');
  assert.equal(classifyAdminRestProbe({ error: new Error('database detail must not be forwarded') }).state, 'unknown');
  assert.equal(classifyAdminRestProbe({ error: new Error('database detail must not be forwarded') }).error, 'The admin RPC health state could not be determined.');
});
