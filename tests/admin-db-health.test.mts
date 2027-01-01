import test from "node:test";
import assert from "node:assert/strict";
import {
  checkDatabaseHealth,
  findMissingPreviewDatabaseColumns,
  PREVIEW_REQUIRED_DATABASE_COLUMNS,
  REQUIRED_DATABASE_COLUMNS,
  REQUIRED_DATABASE_TABLES,
  type DatabaseHealthScope,
} from "../backend/db/health.ts";

type QueryInput = { text: string; values?: unknown[] };
type FakePool = {
  query: (input: QueryInput) => Promise<{ rows: Array<Record<string, unknown>> }>;
  totalCount: number;
  idleCount: number;
  waitingCount: number;
  expiredCount: number;
};

const globalForHealthTest = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: FakePool;
  __yaarlinkDbHealthInFlight?: Partial<Record<DatabaseHealthScope, Promise<unknown>>>;
};

function installPool(query: FakePool["query"]): void {
  globalForHealthTest.__arenaNextJsPostgresqlPool = {
    query,
    totalCount: 0,
    idleCount: 0,
    waitingCount: 0,
    expiredCount: 0,
  };
}

function previewRows(): Array<Record<string, unknown>> {
  return PREVIEW_REQUIRED_DATABASE_COLUMNS.map(({ schema, table, column }) => ({
    table_schema: schema,
    table_name: table,
    column_name: column,
  }));
}

function appRows(): Array<Record<string, unknown>> {
  return REQUIRED_DATABASE_COLUMNS.map(({ table, column }) => ({
    table_schema: "public",
    table_name: table,
    column_name: column,
  }));
}

test("Preview and app health probes use independent schemas and in-flight entries", async () => {
  const originalPool = globalForHealthTest.__arenaNextJsPostgresqlPool;
  const queries: QueryInput[] = [];
  const pending = new Map<DatabaseHealthScope, (value: { rows: Array<Record<string, unknown>> }) => void>();
  installPool((input) => {
    queries.push(input);
    const scope: DatabaseHealthScope = input.text.includes("current_schema()") ? "app" : "preview";
    return new Promise((resolve) => pending.set(scope, resolve));
  });

  try {
    const preview = checkDatabaseHealth({ scope: "preview" });
    const previewAgain = checkDatabaseHealth({ scope: "preview" });
    const app = checkDatabaseHealth();
    assert.strictEqual(preview, previewAgain, "same-scope probes must share their in-flight result");
    assert.notStrictEqual(preview, app, "different scopes must not share a result");
    assert.equal(queries.length, 2);

    const previewQuery = queries.find((query) => !query.text.includes("current_schema()"));
    const appQuery = queries.find((query) => query.text.includes("current_schema()"));
    assert.ok(previewQuery && appQuery);
    assert.match(previewQuery.text, /table_schema = any/);
    assert.deepEqual(previewQuery.values?.[0], ["admin", "audit", "security"]);
    assert.ok(Array.isArray(previewQuery.values?.[1]));
    assert.match(appQuery.text, /current_schema\(\)/);
    assert.deepEqual(appQuery.values?.[0], [...REQUIRED_DATABASE_TABLES]);

    pending.get("preview")?.({ rows: previewRows() });
    pending.get("app")?.({ rows: appRows() });
    const [previewHealth, appHealth] = await Promise.all([preview, app]);
    assert.equal(previewHealth.ok, true);
    assert.equal(previewHealth.scope, "preview");
    assert.equal(appHealth.ok, true);
    assert.equal(appHealth.scope, "app");

    installPool(async () => ({ rows: previewRows().slice(1) }));
    const degraded = await checkDatabaseHealth({ scope: "preview" });
    assert.equal(degraded.ok, false);
    assert.equal(degraded.missingSchemaItems, 1);
    assert.equal(degraded.scope, "preview");
  } finally {
    globalForHealthTest.__arenaNextJsPostgresqlPool = originalPool;
    delete globalForHealthTest.__yaarlinkDbHealthInFlight;
  }
});

test("Preview missing-column comparison is schema-qualified", () => {
  const rows = previewRows().filter((row) => !(row.table_schema === "admin" && row.table_name === "admin_mfa_status" && row.column_name === "has_verified_totp"));
  const missing = findMissingPreviewDatabaseColumns(rows.map((row) => ({
    schema: row.table_schema as string,
    table: row.table_name as string,
    column: row.column_name as string,
  })));
  assert.deepEqual(missing, [{ schema: "admin", table: "admin_mfa_status", column: "has_verified_totp" }]);
});
