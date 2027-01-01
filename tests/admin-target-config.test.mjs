import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAdminSupabaseProjectConsistency, requireAdminSupabaseTarget, resolveAdminDeploymentEnvironment } from '../lib/admin-target-config.ts';

const preview='https://qwngmsedyepghskoagaj.supabase.co';
const production='https://dqhxgwzjwzvpqiilteld.supabase.co';
test('Preview cannot silently connect to Production or an unspecified project', () => {
  assert.deepEqual(requireAdminSupabaseTarget('preview',preview),{url:preview,production:false});
  assert.throws(() => requireAdminSupabaseTarget(undefined,undefined), /not configured/);
  assert.throws(() => requireAdminSupabaseTarget('preview',undefined), /configured explicitly/);
  assert.throws(() => requireAdminSupabaseTarget('preview',production));
});
test('Production requires the exact Production project URL', () => {
  assert.deepEqual(requireAdminSupabaseTarget('production',production),{url:production,production:true});
  for (const value of [undefined,'',preview,`${production}.evil.test`,`${production}/unexpected`,`${production}?x=1`]) assert.throws(() => requireAdminSupabaseTarget('production',value));
  assert.throws(() => requireAdminSupabaseTarget('staging',production));
});

test('hosted browser and server deployment selectors must both agree', () => {
  assert.equal(resolveAdminDeploymentEnvironment(' preview ', 'preview'), 'preview');
  assert.equal(resolveAdminDeploymentEnvironment('production', 'production'), 'production');
  assert.equal(resolveAdminDeploymentEnvironment(undefined, 'development'), 'development');
  assert.throws(() => resolveAdminDeploymentEnvironment(undefined, 'preview'), /both required/);
  assert.throws(() => resolveAdminDeploymentEnvironment('production', undefined), /both required/);
  assert.throws(() => resolveAdminDeploymentEnvironment('preview', 'production'), /do not match/);
  assert.throws(() => resolveAdminDeploymentEnvironment('production', 'preview'), /do not match/);
});

test('the active admin project selector must match the deployment', () => {
  assert.doesNotThrow(() => assertAdminSupabaseProjectConsistency({ NEXT_PUBLIC_SUPABASE_URL: preview }, 'preview'));
  assert.doesNotThrow(() => assertAdminSupabaseProjectConsistency({ NEXT_PUBLIC_SUPABASE_URL: production, NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL: production }, 'production'));
  // Production admin Auth is deliberately separate from the ordinary app URL.
  assert.doesNotThrow(() => assertAdminSupabaseProjectConsistency({ NEXT_PUBLIC_SUPABASE_URL: preview, NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL: production }, 'production'));
  assert.doesNotThrow(() => assertAdminSupabaseProjectConsistency({ NEXT_PUBLIC_SUPABASE_URL: preview, NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL: production }, 'preview'));
  assert.throws(() => assertAdminSupabaseProjectConsistency({ NEXT_PUBLIC_SUPABASE_URL: production }, 'preview'), /does not match/);
  assert.throws(() => assertAdminSupabaseProjectConsistency({ NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL: preview }, 'production'), /does not match/);
});
