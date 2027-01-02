import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { pgTable, uuid } from "drizzle-orm/pg-core";

// Mirrors the Production creators uniqueness rule. PostgreSQL cannot infer a
// partial unique index from ON CONFLICT (user_id) unless its predicate is
// repeated in the conflict target.
const creators = pgTable("creators", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id").notNull(),
});

test("creator profile creation tolerates an existing user row with the Production partial unique index", async () => {
  const client = new PGlite();
  const db = drizzle(client);

  try {
    await client.exec(`
      CREATE TABLE creators (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL
      );

      CREATE UNIQUE INDEX creators_user_id_unique_idx
        ON creators (user_id)
        WHERE user_id IS NOT NULL;
    `);

    const userId = "11111111-1111-4111-8111-111111111111";

    await db.insert(creators).values({
      id: "22222222-2222-4222-8222-222222222222",
      userId,
    });

    // This is the former implementation: its named target cannot infer the
    // partial unique index and must fail with PostgreSQL 42P10.
    await assert.rejects(
      db
        .insert(creators)
        .values({
          id: "33333333-3333-4333-8333-333333333333",
          userId,
        })
        .onConflictDoNothing({ target: creators.userId }),
      (error) => {
        // Drizzle wraps driver errors in a query error; walk the cause chain
        // to assert the underlying PostgreSQL SQLSTATE without relying on the
        // wrapper's message formatting.
        const seen = new Set();
        let current = error;
        while (current && typeof current === "object" && !seen.has(current)) {
          if (current.code === "42P10") return true;
          seen.add(current);
          current = current.cause;
        }
        return false;
      },
    );

    // The fixed implementation repeats the partial-index predicate so
    // PostgreSQL can infer the intended unique index precisely.
    const inserted = await db
      .insert(creators)
      .values({
        id: "44444444-4444-4444-8444-444444444444",
        userId,
      })
      .onConflictDoNothing({
        target: creators.userId,
        where: sql`${creators.userId} is not null`,
      })
      .returning({ id: creators.id });

    assert.deepEqual(inserted, []);

    const rows = await db.select().from(creators);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.userId, userId);
  } finally {
    await client.close();
  }
});
