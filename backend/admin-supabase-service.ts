import type { AdminContext } from "./admin-api";
import { AdminApiError } from "./admin-api";

function messageOf(error: unknown): string {
  return error && typeof error === "object" && "message" in error ? String(error.message) : "";
}

const RPC_UNAVAILABLE_CODES: Record<string, string> = {
  marketplace_queue_failed: "marketplace_not_connected",
  marketplace_decision_failed: "marketplace_not_connected",
  admin_directory_failed: "admin_rpc_not_connected",
  security_overview_failed: "security_backend_not_connected",
  audit_search_failed: "audit_rpc_not_connected",
  role_change_failed: "role_writes_not_connected",
};

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("code" in error)) return "";
  return typeof error.code === "string" ? error.code : "";
}

type AdminRecord = Record<string, unknown>;

function isRecord(value: unknown): value is AdminRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Return only the explicitly reviewed fields from a database JSON response. */
function allowlistedObject(value: unknown, fields: readonly string[]): AdminRecord | null {
  if (!isRecord(value)) return null;
  const allowed: AdminRecord = {};
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) continue;
    const fieldValue = value[field];
    // Every reviewed field is a scalar. Reject nested objects rather than
    // accidentally forwarding a secret payload under an allowed key.
    if (fieldValue !== null && !["string", "number", "boolean"].includes(typeof fieldValue)) return null;
    allowed[field] = fieldValue;
  }
  return allowed;
}

function allowlistedRows(value: unknown, fields: readonly string[]): AdminRecord[] | null {
  if (!Array.isArray(value)) return null;
  const rows: AdminRecord[] = [];
  for (const row of value) {
    const allowed = allowlistedObject(row, fields);
    if (!allowed) return null;
    rows.push(allowed);
  }
  return rows;
}

function directoryCapability(value: unknown): boolean | undefined {
  // Empty arrays do not prove that a section was authorized. The Preview RPC
  // must explicitly report each capability; older/malformed responses remain
  // unknown instead of being presented as a connected empty directory.
  return typeof value === "boolean" ? value : undefined;
}

function invalidRpcResponse(fallbackCode: string): never {
  throw new AdminApiError(502, fallbackCode, "The admin service returned an invalid response. No substitute data was returned.");
}

function validSecurityAssurance(profile: AdminRecord | null, mfa: AdminRecord | null, authentication: AdminRecord | null): boolean {
  if (!profile || typeof profile.status !== "string" || !mfa || !authentication) return false;
  if (typeof mfa.has_verified_totp !== "boolean" || typeof mfa.totp_factor_count !== "number" || typeof mfa.totp_verified_factor_count !== "number") return false;
  if (!Number.isInteger(mfa.totp_factor_count) || !Number.isInteger(mfa.totp_verified_factor_count) || mfa.totp_factor_count < 0 || mfa.totp_verified_factor_count < 0) return false;
  if (mfa.totp_verified_factor_count > mfa.totp_factor_count || mfa.has_verified_totp !== (mfa.totp_verified_factor_count > 0)) return false;
  return (authentication.aal === "aal1" || authentication.aal === "aal2")
    && typeof authentication.session_registered === "boolean"
    && typeof authentication.active_admin === "boolean"
    && authentication.verified_totp === mfa.has_verified_totp;
}

function throwRpcError(error: unknown, fallbackCode = "admin_rpc_failed"): never {
  const message = messageOf(error);
  if (message.includes("marketplace_not_connected")) {
    throw new AdminApiError(503, "marketplace_not_connected", "The marketplace database is not connected to this environment.");
  }
  if (message.includes("not_authorized") || message.includes("permission_denied")) {
    throw new AdminApiError(403, "admin_permission_denied", "Your admin role does not allow this operation.");
  }
  if (message.includes("invalid_transition") || message.includes("reason_required") || message.includes("invalid_action")) {
    throw new AdminApiError(409, "invalid_transition", "The record state or decision is no longer valid. Refresh and try again.");
  }
  // PostgREST reports an unloaded/missing function or table as a schema-cache
  // error. Expose that as an explicit capability state, not a generic 502.
  // Other RPC failures remain 502 so authorization and validation errors are
  // never hidden behind an "unavailable" response.
  if (["PGRST106", "PGRST202", "PGRST203"].includes(errorCode(error)) || /could not find the (function|table)|schema must be one of/i.test(message)) {
    const code = RPC_UNAVAILABLE_CODES[fallbackCode] ?? "admin_rpc_not_connected";
    throw new AdminApiError(503, code, "The required admin database function is not connected to this environment. No substitute data was returned.");
  }
  throw new AdminApiError(502, fallbackCode, "The admin service could not complete the request. No substitute data was returned.");
}

const MARKETPLACE_QUEUE_FIELDS = {
  creator: ["id", "display_name", "status", "verification_status", "platform", "category", "followers", "location", "instagram", "youtube", "profile_url", "bio", "created_at"],
  campaign: ["id", "title", "business_name", "status", "verification_status", "description", "budget", "category", "location", "language", "format", "website", "expires_at", "created_at"],
} as const;

export async function getMarketplaceQueue(context: AdminContext, kind: "creator" | "campaign"): Promise<Record<string, unknown>[]> {
  const result = context.production
    ? await context.client.schema("public").rpc("production_admin_review_queue", { p_kind: kind })
    : await context.client.schema("admin").rpc("marketplace_review_queue", { p_kind: kind });
  if (result.error) throwRpcError(result.error, "marketplace_queue_failed");
  // A malformed successful response is not an empty queue. Keep the API's
  // field allowlist as well as its shape validation so no unexpected RPC
  // payload is forwarded to the browser.
  const rows = allowlistedRows(result.data, MARKETPLACE_QUEUE_FIELDS[kind]);
  if (!rows) invalidRpcResponse("marketplace_queue_failed");
  return rows;
}

export async function decideMarketplace(context: AdminContext, input: {
  kind: "creator" | "campaign";
  id: string;
  action: "approve" | "reject";
  reason: string | null;
}): Promise<void> {
  const args = { p_kind: input.kind, p_id: input.id, p_action: input.action, p_reason: input.reason };
  const result = context.production
    ? await context.client.schema("public").rpc("production_admin_review_decision", args)
    : await context.client.schema("admin").rpc("marketplace_review_decision", args);
  if (result.error) throwRpcError(result.error, "marketplace_decision_failed");
}

export async function getAdminDirectory(context: AdminContext): Promise<Record<string, unknown>> {
  if (!context.production) {
    const result = await context.client.schema("admin").rpc("admin_directory");
    if (result.error) throwRpcError(result.error, "admin_directory_failed");
    if (!isRecord(result.data)) invalidRpcResponse("admin_directory_failed");
    const profiles = allowlistedRows(result.data.profiles, ["auth_user_id", "display_name", "status", "is_owner", "created_at", "last_login_at"]);
    const roles = allowlistedRows(result.data.roles, ["key", "name", "description", "is_system"]);
    const assignments = allowlistedRows(result.data.assignments, ["auth_user_id", "role_key", "granted_at", "expires_at", "is_current", "revoked_at", "revoke_reason"]);
    const invitations = allowlistedRows(result.data.invitations, ["id", "email", "status", "intended_role_key", "expires_at", "accepted_at", "created_at"]);
    if (!profiles || !roles || !assignments || !invitations) invalidRpcResponse("admin_directory_failed");
    const profilesSupported = directoryCapability(result.data.profiles_supported);
    const rolesSupported = directoryCapability(result.data.roles_supported);
    const assignmentsSupported = directoryCapability(result.data.assignments_supported);
    const invitationsSupported = directoryCapability(result.data.invitations_supported);
    const roleWritesSupported = directoryCapability(result.data.role_writes_supported);
    const capabilities = [profilesSupported, rolesSupported, assignmentsSupported, invitationsSupported, roleWritesSupported];
    return {
      profiles,
      roles,
      assignments,
      invitations,
      ...(profilesSupported === undefined ? {} : { profiles_supported: profilesSupported }),
      ...(rolesSupported === undefined ? {} : { roles_supported: rolesSupported }),
      ...(assignmentsSupported === undefined ? {} : { assignments_supported: assignmentsSupported }),
      ...(invitationsSupported === undefined ? {} : { invitations_supported: invitationsSupported }),
      ...(roleWritesSupported === undefined ? {} : { role_writes_supported: roleWritesSupported }),
      capability_metadata_complete: capabilities.every((capability) => typeof capability === "boolean"),
    };
  }

  // Production exposes the existing RLS-protected admin tables. Do not invent
  // invitation or role-write operations that have no reviewed RPC here.
  const [profiles, roles, assignments] = await Promise.all([
    context.client.schema("admin").from("admin_profiles").select("auth_user_id,display_name,status,is_owner,created_at,last_login_at"),
    context.client.schema("admin").from("admin_roles").select("key,name,description,is_system"),
    context.client.schema("admin").from("admin_role_assignments").select("auth_user_id,role_key,granted_at,expires_at,is_current,revoked_at,revoke_reason"),
  ]);
  if (profiles.error || roles.error || assignments.error) {
    throw new AdminApiError(502, "admin_directory_failed", "The admin directory is not available in this environment.");
  }
  return {
    profiles: profiles.data ?? [],
    roles: roles.data ?? [],
    assignments: assignments.data ?? [],
    invitations: [],
    profiles_supported: true,
    roles_supported: true,
    assignments_supported: true,
    invitations_supported: false,
    role_writes_supported: false,
    capability_metadata_complete: true,
  };
}

export async function getSecurityOverview(context: AdminContext): Promise<Record<string, unknown>> {
  if (context.production) {
    throw new AdminApiError(503, "security_backend_not_connected", "The Production security read RPC is not available; no security records were substituted.");
  }
  const result = await context.client.schema("admin").rpc("admin_security_overview");
  if (result.error) throwRpcError(result.error, "security_overview_failed");
  if (!isRecord(result.data)) invalidRpcResponse("security_overview_failed");
  const profile = allowlistedObject(result.data.profile, ["auth_user_id", "display_name", "status", "is_owner", "last_login_at", "created_at"]);
  const mfa = allowlistedObject(result.data.mfa, ["has_verified_totp", "totp_factor_count", "totp_verified_factor_count", "last_factor_verified_at", "last_factor_updated_at", "last_synced_at", "enrollment_required"]);
  const authentication = allowlistedObject(result.data.authentication, ["aal", "session_registered", "active_admin", "verified_totp"]);
  const sessions = allowlistedRows(result.data.sessions, ["session_id", "auth_user_id", "aal_at_issue", "created_at", "last_seen_at", "revoked_at", "revoke_reason"]);
  const events = allowlistedRows(result.data.events, ["id", "occurred_at", "event_type", "severity", "auth_user_id", "actor_auth_user_id"]);
  const alerts = allowlistedRows(result.data.alerts, ["id", "title", "severity", "status", "assigned_to", "created_at", "resolved_at"]);
  if (!validSecurityAssurance(profile, mfa, authentication) || !sessions || !events || !alerts) invalidRpcResponse("security_overview_failed");
  return {
    profile,
    mfa,
    authentication,
    sessions,
    events,
    alerts,
    // This module is deliberately read-only. Do not trust a capability flag
    // from an older RPC or expose a registry-only revocation control.
    read_only: true,
    session_revocation_supported: false,
  };
}

export async function searchSupabaseAudit(context: AdminContext, input: {
  query: string;
  action: string;
  from: string | null;
  to: string | null;
  limit: number;
  offset: number;
}): Promise<Record<string, unknown>> {
  if (context.production) {
    throw new AdminApiError(503, "audit_rpc_not_connected", "The Production audit search RPC is not available; use the connected app audit schema instead.");
  }
  const result = await context.client.schema("admin").rpc("admin_audit_search", {
    p_query: input.query,
    p_action: input.action,
    p_from: input.from,
    p_to: input.to,
    p_limit: input.limit,
    p_offset: input.offset,
  });
  if (result.error) throwRpcError(result.error, "audit_search_failed");
  if (!isRecord(result.data) || !Array.isArray(result.data.rows) || !result.data.rows.every(isRecord)) invalidRpcResponse("audit_search_failed");
  const total = result.data.total;
  if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0) invalidRpcResponse("audit_search_failed");
  return result.data;
}

export async function setAdminRole(context: AdminContext, input: {
  userId: string;
  role: string;
  action: "grant" | "revoke";
  reason: string;
}): Promise<void> {
  if (context.production) {
    throw new AdminApiError(503, "role_writes_not_connected", "Role writes require a reviewed Production RPC; no direct table mutation was attempted.");
  }
  const result = await context.client.schema("admin").rpc("admin_set_role", {
    p_user_id: input.userId,
    p_role_key: input.role,
    p_action: input.action,
    p_reason: input.reason || null,
  });
  if (result.error) throwRpcError(result.error, "role_change_failed");
}
