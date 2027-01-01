import { getDatabasePoolConfig, normalizeDatabaseConnectionString } from "./db/connection-config";
import { resolveAdminDeploymentEnvironment } from "@/lib/admin-target-config";

export class AdminTargetError extends Error {
  readonly code: "database_not_configured" | "database_target_not_allowed";

  constructor(code: "database_not_configured" | "database_target_not_allowed", message: string) {
    super(message);
    this.name = "AdminTargetError";
    this.code = code;
  }
}

function isLoopback(hostname: string): boolean {
  const value = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return value === "localhost" || value.endsWith(".localhost") || value === "127.0.0.1" || value === "::1";
}

function validatePoolConfig(env: Record<string, string | undefined>): void {
  try {
    getDatabasePoolConfig(env);
  } catch {
    throw new AdminTargetError("database_target_not_allowed", "The marketplace database connection does not satisfy the required verified-TLS policy.");
  }
}

/**
 * Fail closed before creating an app database pool for an admin module.
 *
 * Preview must never silently inherit Production credentials. The allowed
 * remote target is the dedicated Preview project; local development may use
 * loopback only. Production code remains pinned to its existing target, but
 * this branch does not run or authorize any migration.
 */
export function assertAdminDatabaseTarget(env?: Record<string, string | undefined>): void {
  // Keep direct process.env member accesses in the default hosted path. Next.js
  // inlines those references into the server bundle; reading them through a
  // dynamic process.env object does not, allowing a stale runtime browser value
  // to disagree with the already-verified API selector.
  const target = env ?? process.env;
  const runtimeEnvironment = !env || env === process.env;
  const serverEnvironment = runtimeEnvironment ? process.env.VERCEL_ENV : env?.VERCEL_ENV;
  const publicEnvironment = runtimeEnvironment ? process.env.NEXT_PUBLIC_VERCEL_ENV : env?.NEXT_PUBLIC_VERCEL_ENV;
  let deployment: string;
  let resolvedDeployment: string | undefined;
  try {
    resolvedDeployment = resolveAdminDeploymentEnvironment(serverEnvironment, publicEnvironment);
    deployment = resolvedDeployment ?? "development";
  } catch {
    throw new AdminTargetError("database_target_not_allowed", "The admin browser and API database environments do not match. No database connection was attempted.");
  }
  if (!["production", "preview", "development"].includes(deployment)) {
    throw new AdminTargetError("database_target_not_allowed", "The admin database environment is not recognized.");
  }
  const connection = target.DATABASE_URL;
  if (!connection?.trim()) {
    throw new AdminTargetError("database_not_configured", "The marketplace database is not configured for this environment.");
  }

  let url: URL;
  try {
    url = new URL(normalizeDatabaseConnectionString(connection));
  } catch {
    throw new AdminTargetError("database_not_configured", "The marketplace database connection is not valid.");
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new AdminTargetError("database_target_not_allowed", "The marketplace database target is not allowed.");
  }

  const local = isLoopback(url.hostname) || (!url.hostname && url.searchParams.get("host")?.startsWith("/"));
  if (!local && (!resolvedDeployment || deployment === "development")) {
    throw new AdminTargetError("database_target_not_allowed", "A remote admin database requires explicit, matching Preview or Production environment selectors.");
  }
  if (local && deployment !== "production") {
    // Connection validation still applies to loopback URLs.
    validatePoolConfig(target);
    return;
  }

  const expectedRef = deployment === "production" ? "dqhxgwzjwzvpqiilteld" : "qwngmsedyepghskoagaj";
  const direct = url.hostname === `db.${expectedRef}.supabase.co`;
  let username = "";
  try {
    username = decodeURIComponent(url.username);
  } catch {
    throw new AdminTargetError("database_target_not_allowed", "The marketplace database target is not allowed.");
  }
  const pooler = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) && username.endsWith(`.${expectedRef}`);
  if ((!direct && !pooler) || url.pathname !== "/postgres" || url.searchParams.has("host")) {
    throw new AdminTargetError("database_target_not_allowed", "The marketplace database is not connected to the allowed environment.");
  }

  // This also rejects unverified remote TLS and insecure connection settings.
  validatePoolConfig(target);
}
