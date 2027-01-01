import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import type { QueryConfig } from "pg";
import { logError, logEvent } from "@/backend/observability";
import { getDatabasePoolSnapshot, getPool, type DatabasePoolSnapshot } from "./index";
import {
  accountTokens,
  adminAuditLogs,
  applications,
  auditEvents,
  authFailureLockouts,
  brands,
  campaigns,
  contacts,
  creators,
  notifications,
  pendingSignups,
  rateLimitBuckets,
  reports,
  settings,
  userSessions,
  users,
} from "./schema";

/**
 * Deep database health check.
 *
 * A successful TCP connection or `select 1` is not enough for this app: a
 * reachable but unmigrated/partially migrated database would still fail every
 * real request. The required table/column pairs are derived from the Drizzle
 * schema and checked in the database schema that unqualified app queries use.
 */

const REQUIRED_TABLES: readonly PgTable[] = [
  users,
  pendingSignups,
  accountTokens,
  userSessions,
  brands,
  creators,
  campaigns,
  applications,
  notifications,
  contacts,
  reports,
  settings,
  adminAuditLogs,
  auditEvents,
  rateLimitBuckets,
  authFailureLockouts,
];

export type DatabaseSchemaColumn = {
  table: string;
  column: string;
};

export const REQUIRED_DATABASE_COLUMNS: readonly DatabaseSchemaColumn[] = REQUIRED_TABLES.flatMap((table) => {
  const config = getTableConfig(table);
  return config.columns.map((column) => ({ table: config.name, column: column.name }));
});

export const REQUIRED_DATABASE_TABLES: readonly string[] = Array.from(
  new Set(REQUIRED_DATABASE_COLUMNS.map(({ table }) => table)),
);

export type DatabaseHealthScope = "app" | "preview";

export type PreviewDatabaseSchemaColumn = DatabaseSchemaColumn & {
  schema: string;
};

function previewColumns(schema: string, table: string, columns: readonly string[]): PreviewDatabaseSchemaColumn[] {
  return columns.map((column) => ({ schema, table, column }));
}

/**
 * The Preview admin runtime deliberately has no public marketplace schema.
 * Check the columns consumed by its mediated RPCs instead of requiring the
 * Drizzle application tables in `current_schema()` (usually `public`).
 */
export const PREVIEW_REQUIRED_DATABASE_COLUMNS: readonly PreviewDatabaseSchemaColumn[] = [
  ...previewColumns("admin", "admin_profiles", [
    "auth_user_id", "display_name", "email_snapshot", "status", "is_owner", "invited_by", "invitation_id",
    "invitation_kind", "last_login_at", "suspended_at", "suspended_reason", "deactivated_at", "created_at", "updated_at",
  ]),
  ...previewColumns("admin", "admin_roles", ["key", "name", "description", "is_system", "created_at", "updated_at"]),
  ...previewColumns("admin", "admin_role_assignments", [
    "id", "auth_user_id", "role_key", "granted_by", "granted_at", "expires_at", "is_current", "revoked_at", "revoked_by", "revoke_reason", "reason",
  ]),
  ...previewColumns("admin", "admin_invitations", [
    "id", "email", "invited_by", "invitation_kind", "operator_authorization_ref", "intended_role_key", "status", "token_hash",
    "expires_at", "accepted_at", "accepted_auth_user_id", "created_at", "updated_at",
  ]),
  ...previewColumns("admin", "admin_session_registry", [
    "session_id", "auth_user_id", "aal_at_issue", "ip", "user_agent", "created_at", "last_seen_at", "revoked_at", "revoked_by", "revoke_reason",
  ]),
  ...previewColumns("admin", "admin_mfa_status", [
    "auth_user_id", "totp_verified_factor_count", "has_verified_totp", "last_factor_verified_at", "last_synced_at", "enrollment_required",
  ]),
  ...previewColumns("audit", "audit_log", [
    "id", "prev_hash", "row_hash", "occurred_at", "actor_auth_user_id", "actor_profile_id", "actor_role_snapshot", "action",
    "resource_type", "resource_id", "outcome", "aal_at_action", "ip", "user_agent", "request_id", "before_state", "after_state", "reason", "metadata",
  ]),
  ...previewColumns("security", "security_events", [
    "id", "occurred_at", "event_type", "severity", "auth_user_id", "actor_auth_user_id", "ip", "user_agent", "detail", "created_at",
  ]),
  ...previewColumns("security", "security_alerts", [
    "id", "event_id", "title", "severity", "status", "assigned_to", "resolution_note", "resolved_by", "resolved_at", "created_at", "updated_at",
  ]),
];

function schemaColumnKey({ table, column }: DatabaseSchemaColumn): string {
  return `${table}\0${column}`;
}

function previewSchemaColumnKey({ schema, table, column }: PreviewDatabaseSchemaColumn): string {
  return `${schema}\0${table}\0${column}`;
}

/** Pure comparisons used by the health probe and tests. */
export function findMissingDatabaseColumns(
  existingColumns: Iterable<DatabaseSchemaColumn>,
): DatabaseSchemaColumn[] {
  const existing = new Set<string>();
  for (const column of existingColumns) existing.add(schemaColumnKey(column));
  return REQUIRED_DATABASE_COLUMNS.filter((column) => !existing.has(schemaColumnKey(column)));
}

export function findMissingPreviewDatabaseColumns(
  existingColumns: Iterable<PreviewDatabaseSchemaColumn>,
): PreviewDatabaseSchemaColumn[] {
  const existing = new Set<string>();
  for (const column of existingColumns) existing.add(previewSchemaColumnKey(column));
  return PREVIEW_REQUIRED_DATABASE_COLUMNS.filter((column) => !existing.has(previewSchemaColumnKey(column)));
}

export type DatabaseHealth = {
  ok: boolean;
  status: "ok" | "degraded";
  checks: {
    database: "ok" | "fail";
    schema: "ok" | "fail";
  };
  /** Null when the database itself could not be queried, so schema state is unknown. */
  missingSchemaItems: number | null;
  checkedAt: string;
  pool: DatabasePoolSnapshot;
  /** Identifies which schema contract was checked; never a raw connection URL. */
  scope?: DatabaseHealthScope;
};

const DATABASE_HEALTH_QUERY_TIMEOUT_MS = 3_000;

const globalForDbHealth = globalThis as typeof globalThis & {
  __yaarlinkDbHealthInFlight?: Partial<Record<DatabaseHealthScope, Promise<DatabaseHealth>>>;
};

type ExistingColumnRow = {
  table_schema: string;
  table_name: string;
  column_name: string;
};

async function runDatabaseHealthCheck(scope: DatabaseHealthScope): Promise<DatabaseHealth> {
  const checkedAt = new Date().toISOString();
  const preview = scope === "preview";
  const requiredTables = preview
    ? [...new Set(PREVIEW_REQUIRED_DATABASE_COLUMNS.map(({ table }) => table))]
    : [...REQUIRED_DATABASE_TABLES];
  const requiredSchemas = preview
    ? [...new Set(PREVIEW_REQUIRED_DATABASE_COLUMNS.map(({ schema }) => schema))]
    : [];

  try {
    // The app health contract continues to use current_schema(). Preview uses
    // explicit schemas because its public app schema is intentionally absent.
    const query = preview ? {
      text: `
        select table_schema, table_name, column_name
        from information_schema.columns
        where table_schema = any($1::text[])
          and table_name = any($2::text[])
      `,
      values: [requiredSchemas, requiredTables],
      query_timeout: DATABASE_HEALTH_QUERY_TIMEOUT_MS,
    } as QueryConfig<[string[], string[]]> : {
      text: `
        select table_schema, table_name, column_name
        from information_schema.columns
        where table_schema = current_schema()
          and table_name = any($1::text[])
      `,
      values: [requiredTables],
      query_timeout: DATABASE_HEALTH_QUERY_TIMEOUT_MS,
    } as QueryConfig<[string[]]>;

    const result = preview
      ? await getPool().query<ExistingColumnRow, [string[], string[]]>(query as QueryConfig<[string[], string[]]>)
      : await getPool().query<ExistingColumnRow, [string[]]>(query as QueryConfig<[string[]]>);
    const existingColumns = result.rows.map((row) => ({
      schema: row.table_schema,
      table: row.table_name,
      column: row.column_name,
    }));
    const missing = preview
      ? findMissingPreviewDatabaseColumns(existingColumns)
      : findMissingDatabaseColumns(existingColumns);

    if (missing.length > 0) {
      logEvent("error", "database.schema_incomplete", {
        component: "database-health",
        operation: "schema_check",
        scope,
        missingCount: missing.length,
        missing: missing.slice(0, 20).map((column) => {
          const qualified = column as PreviewDatabaseSchemaColumn;
          return qualified.schema ? `${qualified.schema}.${column.table}.${column.column}` : `${column.table}.${column.column}`;
        }),
      });
    }

    return {
      ok: missing.length === 0,
      status: missing.length === 0 ? "ok" : "degraded",
      checks: {
        database: "ok",
        schema: missing.length === 0 ? "ok" : "fail",
      },
      missingSchemaItems: missing.length,
      checkedAt,
      pool: getDatabasePoolSnapshot(),
      scope,
    };
  } catch (error) {
    logError("database.health_check_failed", error, {
      component: "database-health",
      operation: "connectivity_and_schema_check",
      scope,
    });
    return {
      ok: false,
      status: "degraded",
      checks: {
        database: "fail",
        schema: "fail",
      },
      missingSchemaItems: null,
      checkedAt,
      pool: getDatabasePoolSnapshot(),
      scope,
    };
  }
}

/**
 * Check database connectivity and required schema.
 *
 * Concurrent probes share one in-flight query so a burst cannot stampede a
 * degraded database. Completed results are deliberately not cached: the next
 * probe must reflect the database's current state rather than hiding a new
 * outage or a just-completed recovery behind a stale result.
 */
export function checkDatabaseHealth(options: { scope?: DatabaseHealthScope } = {}): Promise<DatabaseHealth> {
  const scope = options.scope ?? "app";
  const inFlightByScope = globalForDbHealth.__yaarlinkDbHealthInFlight ??= {};
  const existing = inFlightByScope[scope];
  if (existing) return existing;

  const inFlight = runDatabaseHealthCheck(scope).finally(() => {
    if (inFlightByScope[scope] === inFlight) delete inFlightByScope[scope];
  });

  inFlightByScope[scope] = inFlight;
  return inFlight;
}
