import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getBearerToken } from "./health-diagnostics";
import { assertAdminSupabaseProjectConsistency, requireAdminSupabaseTarget, resolveAdminDeploymentEnvironment } from "@/lib/admin-target-config";
import { verifyPreviewIdentity, verifyProductionIdentity } from "./admin-preview-verified-identity.mjs";
import { isAllowedMutationOrigin } from "@/shared/csrf";
import { logEvent } from "./observability";
import { classifyAdminRestProbe, type AdminRestProbeHealth } from "./admin-rest-health";
import { adminPermissionRpcTarget } from "./admin-permission-target";

// Schema-qualified Preview functions need an ungenerated, dynamic client type.
// The runtime target is still pinned by requireAdminSupabaseTarget above.
export type AdminClient = SupabaseClient<any, any, any>;

export type AdminContext = {
  identity: { sub: string; session_id: string; aal: "aal1" | "aal2" };
  client: AdminClient;
  token: string;
  production: boolean;
  /** Present for the health probe when the permission RPC itself is unavailable. */
  authorizationProbe?: AdminRestProbeHealth;
};

export type AdminPermissionOptions = {
  /** Allow only Preview health to inspect an unavailable authorization RPC. */
  probeOnly?: boolean;
  /** Verify a secure session without requiring a platform-admin role. */
  sessionOnly?: boolean;
};

export class AdminApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly publicMessage: string;

  constructor(status: number, code: string, publicMessage: string) {
    super(publicMessage);
    this.name = "AdminApiError";
    this.status = status;
    this.code = code;
    this.publicMessage = publicMessage;
  }
}

export function adminHeaders(): Headers {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
    Vary: "Authorization",
  });
  return headers;
}

export function adminJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: adminHeaders() });
}

export function adminUnavailable(module: string, message: string, code = "backend_not_connected") {
  return {
    module,
    status: "unavailable" as const,
    capability: "unavailable" as const,
    code,
    message,
    rows: [],
  };
}

export function assertAdminMutationOrigin(request: Request): void {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase())) return;
  const requestHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host");
  if (!isAllowedMutationOrigin({
    method: request.method,
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
    secFetchSite: request.headers.get("sec-fetch-site"),
    requestHost,
  })) {
    throw new AdminApiError(403, "forbidden_origin", "Cross-origin admin mutations are not allowed.");
  }
}

function deploymentEnvironment(): string | undefined {
  try {
    // next.config.ts bakes the browser selector into the client bundle. Never
    // let that bundle and the API runtime select different Supabase tenants.
    return resolveAdminDeploymentEnvironment(process.env.VERCEL_ENV, process.env.NEXT_PUBLIC_VERCEL_ENV);
  } catch {
    throw new AdminApiError(503, "admin_environment_mismatch", "The admin browser and API environments do not match. Redeploy the Preview with consistent configuration.");
  }
}

function isAdminSchemaUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  const message = "message" in error ? String(error.message) : "";
  return ["PGRST106", "PGRST202", "PGRST203"].includes(code)
    || /schema must be one of|could not find the function/i.test(message);
}

/**
 * A real authorization denial is a successful RPC response with data === false.
 * RPC/network/schema errors are backend failures, not proof that the user lacks
 * a role. Keep access denied in either case, but report the failure accurately.
 */
export function assertAdminPermissionRpcResult(result: { data: unknown; error: unknown }): void {
  if (result.error) {
    if (isAdminSchemaUnavailableError(result.error)) {
      throw new AdminApiError(503, "admin_rpc_not_connected", "The admin authorization RPC is not connected to this environment. Access remains denied.");
    }
    throw new AdminApiError(503, "admin_authorization_backend_failed", "The admin authorization backend could not complete the permission check. Access remains denied.");
  }
  if (result.data === false) {
    throw new AdminApiError(403, "admin_permission_denied", "Your admin role does not allow this operation.");
  }
  if (result.data !== true) {
    throw new AdminApiError(502, "admin_permission_response_invalid", "The admin authorization backend returned an invalid permission response. Access remains denied.");
  }
}

function adminCredentials(): { url: string; production: boolean; key: string } {
  const deployment = deploymentEnvironment();
  const configuredUrl = deployment === "production"
    ? process.env.NEXT_PUBLIC_YAARLINK_ADMIN_SUPABASE_URL
    : process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = deployment === "production"
    ? process.env.NEXT_PUBLIC_YAARLINK_ADMIN_PUBLISHABLE_KEY
    : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key?.trim() || !configuredUrl?.trim()) {
    throw new AdminApiError(503, "admin_auth_not_configured", "Admin authentication is not configured for this environment.");
  }
  try {
    assertAdminSupabaseProjectConsistency(process.env, deployment);
    const target = requireAdminSupabaseTarget(deployment, configuredUrl);
    return { ...target, key };
  } catch {
    throw new AdminApiError(503, "admin_environment_mismatch", "The admin Supabase project does not match the deployment environment. Access remains denied.");
  }
}

/**
 * Verify the exact bearer token at the pinned Auth project, then ask the
 * database to re-check active admin, AAL2, current session, TOTP and role.
 * The browser never supplies an identity or permission claim to this function.
 */
export async function requireAdminPermission(
  request: Request,
  permission: string,
  options: AdminPermissionOptions = {},
): Promise<AdminContext> {
  assertAdminMutationOrigin(request);
  const token = getBearerToken(request.headers.get("authorization"));
  if (!token || token.length > 8192) {
    throw new AdminApiError(401, "admin_auth_required", "A valid admin session is required.");
  }
  const { url, production, key } = adminCredentials();
  let identity;
  try {
    identity = production
      ? await verifyProductionIdentity(token, key)
      : await verifyPreviewIdentity(token, key);
  } catch {
    throw new AdminApiError(401, "admin_auth_invalid", "The admin session could not be verified.");
  }
  if (identity.aal !== "aal2") {
    throw new AdminApiError(403, "aal2_required", "Two-factor authentication is required.");
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Agency routes use this branch instead of platform RBAC. The database
  // predicate checks AAL2, a verified TOTP and the current Auth session;
  // tenant membership or an explicit platform permission is still required by
  // the subsequent agency RPC.
  if (options.sessionOnly) {
    if (production) {
      throw new AdminApiError(503, "agency_schema_not_available", "Agency management is not connected to Production. No agency data or write was attempted.");
    }
    try {
      await assertAgencySessionRpc(client);
      return Object.freeze({ identity, client, token, production });
    } catch (error) {
      if (error instanceof AdminApiError) throw error;
      if (isAdminSchemaUnavailableError(error)) {
        throw new AdminApiError(503, "agency_schema_not_available", "The agency secure-session backend is not connected. Access remains denied.");
      }
      throw new AdminApiError(503, "admin_authorization_backend_failed", "The agency secure-session backend could not be completed. Access remains denied.");
    }
  }

  const handleProbe = (probe: AdminRestProbeHealth): AdminContext => {
    // Only Preview System Health may inspect an unavailable RPC. It receives
    // no module data and remains degraded even if a later probe succeeds.
    if (options.probeOnly && !production && probe.state !== "ok"
      && probe.state !== "authorization_denied" && probe.state !== "authentication_failed") {
      return Object.freeze({ identity, client, token, production, authorizationProbe: probe });
    }
    if (probe.state === "ok") {
      return Object.freeze({ identity, client, token, production, authorizationProbe: probe });
    }
    if (probe.state === "schema_not_exposed") {
      throw new AdminApiError(503, "admin_schema_not_exposed", "The admin schema is not exposed by PostgREST. Access remains denied.");
    }
    if (probe.state === "rpc_unavailable" || probe.state === "transport_unavailable" || probe.state === "invalid_response" || probe.state === "unknown") {
      throw new AdminApiError(503, probe.state === "transport_unavailable" ? "admin_backend_unavailable" : "admin_rpc_not_connected", "The admin authorization RPC could not be completed. Access remains denied.");
    }
    if (probe.state === "authentication_failed") {
      throw new AdminApiError(401, "admin_auth_invalid", "The admin session could not be verified by PostgREST.");
    }
    throw new AdminApiError(403, "admin_permission_denied", "Your admin role does not allow this operation.");
  };

  if (!permission.trim()) {
    throw new AdminApiError(500, "invalid_permission", "No valid admin permission was supplied.");
  }

  const permissionTarget = adminPermissionRpcTarget(production);
  let probe: AdminRestProbeHealth;
  try {
    // Production exposes only narrow public RPC wrappers. Preview stays on its
    // isolated admin schema. Both predicates re-check current DB-side RBAC.
    const result = permissionTarget.schema === "public"
      ? await client.rpc(permissionTarget.functionName, { p_key: permission })
      : await client.schema(permissionTarget.schema).rpc(permissionTarget.functionName, { p_key: permission });
    probe = classifyAdminRestProbe(result);
  } catch (error) {
    if (error instanceof AdminApiError) throw error;
    logEvent("warn", "admin.permission_check_failed", {
      component: "admin-api",
      environment: production ? "production" : "preview",
      errorName: error instanceof Error ? error.name : "Error",
    });
    probe = classifyAdminRestProbe({ error });
  }
  return handleProbe(probe);
}

/** Execute the narrow session predicate in the isolated admin schema. */
export async function assertAgencySessionRpc(client: AdminClient): Promise<void> {
  const result = await client.schema("admin").rpc("agency_session_authorized");
  if (result.error) throw result.error;
  if (result.data !== true) {
    throw new AdminApiError(403, "admin_permission_denied", "A current AAL2 session with verified TOTP is required.");
  }
}

/** Authenticate an agency caller without turning tenant membership into platform RBAC. */
export async function requireAdminSession(request: Request): Promise<AdminContext> {
  return requireAdminPermission(request, "agencies.session", { sessionOnly: true });
}

export async function readAdminJson(request: Request): Promise<Record<string, unknown>> {
  const maxBytes = 32_768;
  const length = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(length) && length > maxBytes) {
    throw new AdminApiError(413, "request_too_large", "The admin request is too large.");
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new AdminApiError(400, "invalid_json", "Send a valid JSON request body.");
  }
  if (new TextEncoder().encode(raw).byteLength > maxBytes) {
    throw new AdminApiError(413, "request_too_large", "The admin request is too large.");
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new AdminApiError(400, "invalid_json", "Send a valid JSON request body.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AdminApiError(400, "invalid_json", "The request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

export function adminErrorResponse(request: Request, error: unknown, module = "admin"): Response {
  if (error instanceof AdminApiError) {
    return adminJson({ error: error.publicMessage, code: error.code, module }, error.status);
  }
  const name = error instanceof Error ? error.name : "Error";
  logEvent("warn", "admin.api_failed", {
    component: "admin-api",
    module,
    method: request.method,
    errorName: name,
  });
  return adminJson(
    { error: "The admin operation could not be completed. No data was changed by this request.", code: "admin_operation_failed", module },
    500,
  );
}

export function stringParam(value: string | null, fallback = ""): string {
  return value?.trim() || fallback;
}

export function integerParam(value: string | null, fallback: number, min: number, max: number): number {
  if (value === null || value.trim() === "") return fallback;
  if (!/^-?\d+$/.test(value.trim())) throw new AdminApiError(400, "invalid_pagination", "Pagination values must be integers.");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new AdminApiError(400, "invalid_pagination", `Pagination values must be between ${min} and ${max}.`);
  }
  return parsed;
}

export function dateParam(value: string | null, name: string): Date | null {
  if (!value?.trim()) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    throw new AdminApiError(400, "invalid_date", `${name} must use YYYY-MM-DD.`);
  }
  const date = new Date(`${value.trim()}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value.trim()) {
    throw new AdminApiError(400, "invalid_date", `${name} must be a valid calendar date.`);
  }
  return date;
}

export function dateRange(from: Date | null, to: Date | null): { from: Date; to: Date } {
  // Inputs are calendar dates at UTC midnight. The returned `to` is exclusive
  // so SQL can use `created_at >= from AND created_at < to` without including
  // the following day. With no input, use the last 30 UTC calendar days.
  const now = new Date();
  const end = to ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = from ?? new Date(end.getTime() - 29 * 86_400_000);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start.getTime() > end.getTime() || end.getTime() - start.getTime() > 366 * 86_400_000) {
    throw new AdminApiError(400, "invalid_date_range", "Choose a date range of 366 days or fewer.");
  }
  const exclusiveEnd = new Date(end.getTime() + 86_400_000);
  return { from: start, to: exclusiveEnd };
}

export function uuidParam(value: unknown, name = "id"): string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new AdminApiError(400, "invalid_id", `${name} must be a valid UUID.`);
  }
  return value;
}

export function textParam(value: unknown, name: string, maxLength: number, required = false): string {
  if (value === undefined || value === null) {
    if (required) throw new AdminApiError(400, "validation_failed", `${name} is required.`);
    return "";
  }
  if (typeof value !== "string" || value.length > maxLength) {
    throw new AdminApiError(400, "validation_failed", `${name} must be text of at most ${maxLength} characters.`);
  }
  const cleaned = value.trim();
  if (required && !cleaned) throw new AdminApiError(400, "validation_failed", `${name} is required.`);
  return cleaned;
}
