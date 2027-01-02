import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import test from 'node:test';

const migration = await readFile(
  new URL('../supabase/production/0005_application_creator_trigger_search_path.sql', import.meta.url),
  'utf8',
);

test('Production migration pins the existing application trigger without changing its contract', async () => {
  const db = new PGlite();

  try {
    await db.exec(`
      CREATE ROLE authenticated;

      CREATE TABLE public.creators (
        id uuid PRIMARY KEY,
        user_id uuid
      );

      CREATE TABLE public.applications (
        id uuid PRIMARY KEY,
        user_id uuid,
        creator_id uuid
      );

      CREATE OR REPLACE FUNCTION public.set_application_creator_id()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $function$
      BEGIN
        IF NEW.creator_id IS NULL AND NEW.user_id IS NOT NULL THEN
          SELECT c.id INTO NEW.creator_id
          FROM public.creators c
          WHERE c.user_id = NEW.user_id;
        END IF;
        RETURN NEW;
      END;
      $function$;

      CREATE TRIGGER applications_set_creator_id
      BEFORE INSERT ON public.applications
      FOR EACH ROW
      EXECUTE FUNCTION public.set_application_creator_id();

      GRANT SELECT ON public.creators TO authenticated;
      GRANT SELECT, INSERT ON public.applications TO authenticated;

      INSERT INTO public.creators (id, user_id) VALUES
        ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
        ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    `);

    const before = await db.query(`
      SELECT p.proowner, p.proacl, p.prosecdef, p.prosrc,
             t.tgname, t.tgenabled
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_trigger t ON t.tgfoid = p.oid
      JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'applications'
        AND p.oid = 'public.set_application_creator_id()'::regprocedure
        AND NOT t.tgisinternal
    `);
    assert.equal(before.rowCount, 1);

    await db.exec(migration);

    const after = await db.query(`
      SELECT p.proowner, p.proacl, p.prosecdef, p.prosrc, p.proconfig,
             t.tgname, t.tgenabled
      FROM pg_catalog.pg_proc p
      JOIN pg_catalog.pg_trigger t ON t.tgfoid = p.oid
      JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'applications'
        AND p.oid = 'public.set_application_creator_id()'::regprocedure
        AND NOT t.tgisinternal
    `);
    assert.equal(after.rowCount, 1);
    assert.deepEqual(after.rows[0].proconfig, ['search_path=""']);
    assert.equal(after.rows[0].prosecdef, false);
    assert.equal(after.rows[0].proowner, before.rows[0].proowner);
    assert.deepEqual(after.rows[0].proacl, before.rows[0].proacl);
    assert.equal(after.rows[0].prosrc, before.rows[0].prosrc);
    assert.equal(after.rows[0].tgname, before.rows[0].tgname);
    assert.equal(after.rows[0].tgenabled, before.rows[0].tgenabled);

    // Exercise the existing trigger as an ordinary authenticated caller.
    await db.exec('SET ROLE authenticated');

    const inferred = await db.query(`
      INSERT INTO public.applications (id, user_id, creator_id)
      VALUES (
        '33333333-3333-4333-8333-333333333333',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        NULL
      )
      RETURNING creator_id
    `);
    assert.equal(inferred.rows[0].creator_id, '11111111-1111-4111-8111-111111111111');

    const preserved = await db.query(`
      INSERT INTO public.applications (id, user_id, creator_id)
      VALUES (
        '44444444-4444-4444-8444-444444444444',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        '22222222-2222-4222-8222-222222222222'
      )
      RETURNING creator_id
    `);
    assert.equal(preserved.rows[0].creator_id, '22222222-2222-4222-8222-222222222222');

    const absentUser = await db.query(`
      INSERT INTO public.applications (id, user_id, creator_id)
      VALUES (
        '55555555-5555-4555-8555-555555555555',
        NULL,
        NULL
      )
      RETURNING creator_id
    `);
    assert.equal(absentUser.rows[0].creator_id, null);

    await db.exec('RESET ROLE');

    const count = await db.query('SELECT count(*)::int AS count FROM public.applications');
    assert.equal(count.rows[0].count, 3);
  } finally {
    await db.close();
  }
});
