import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAdminDatabaseTarget, AdminTargetError } from '../backend/admin-database-target.ts';

const pem = '-----BEGIN CERTIFICATE-----\nunit-test-ca\n-----END CERTIFICATE-----';
const preview = 'postgresql://app:example@db.qwngmsedyepghskoagaj.supabase.co:5432/postgres?sslmode=verify-full';
const production = 'postgresql://app:example@db.dqhxgwzjwzvpqiilteld.supabase.co:5432/postgres?sslmode=verify-full';
const selectors = (environment) => ({ VERCEL_ENV: environment, NEXT_PUBLIC_VERCEL_ENV: environment, DATABASE_CA_CERT: pem });

test('admin database targets require matching explicit hosted selectors and the pinned project', () => {
  assert.doesNotThrow(() => assertAdminDatabaseTarget({ ...selectors('preview'), DATABASE_URL: preview }));
  assert.doesNotThrow(() => assertAdminDatabaseTarget({ ...selectors('production'), DATABASE_URL: production }));
  assert.throws(() => assertAdminDatabaseTarget({ ...selectors('preview'), DATABASE_URL: production }), (error) => error instanceof AdminTargetError && error.code === 'database_target_not_allowed');
  assert.throws(() => assertAdminDatabaseTarget({ DATABASE_URL: preview, DATABASE_CA_CERT: pem }), (error) => error instanceof AdminTargetError && error.code === 'database_target_not_allowed');
  assert.throws(() => assertAdminDatabaseTarget({ ...selectors('development'), DATABASE_URL: preview }), (error) => error instanceof AdminTargetError && error.code === 'database_target_not_allowed');
});

test('local loopback remains available without weakening remote target checks', () => {
  assert.doesNotThrow(() => assertAdminDatabaseTarget({ DATABASE_URL: 'postgresql://app:example@localhost:5432/postgres' }));
  assert.throws(() => assertAdminDatabaseTarget({ VERCEL_ENV: 'preview', NEXT_PUBLIC_VERCEL_ENV: 'production', DATABASE_URL: preview }), /do not match/);
});

test('the default runtime path uses matching selectors and still rejects a stale browser value', () => {
  const names = ['VERCEL_ENV', 'NEXT_PUBLIC_VERCEL_ENV', 'DATABASE_URL', 'DATABASE_CA_CERT'] as const;
  const previous = new Map(names.map((name) => [name, process.env[name]]));
  try {
    process.env.VERCEL_ENV = 'production';
    process.env.NEXT_PUBLIC_VERCEL_ENV = 'production';
    process.env.DATABASE_URL = production;
    process.env.DATABASE_CA_CERT = pem;
    assert.doesNotThrow(() => assertAdminDatabaseTarget());
    assert.doesNotThrow(() => assertAdminDatabaseTarget(process.env));

    process.env.NEXT_PUBLIC_VERCEL_ENV = 'preview';
    assert.throws(() => assertAdminDatabaseTarget(), (error) => error instanceof AdminTargetError && error.code === 'database_target_not_allowed');
  } finally {
    for (const name of names) {
      const value = previous.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
