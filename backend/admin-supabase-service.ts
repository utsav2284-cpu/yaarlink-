import type { AdminContext } from "./admin-api";
import { AdminApiError } from "./admin-api";

function messageOf(error: unknown): string {
  return error && typeof error === "object" && "message" in error ? String(error.message) : "";
}

const RPC_UNAVAILABLE_CODES: Record<string, string> = {
  marketplace_queue_failed: "marketplace_not_connected",
  marketplace_decision_failed: "marketplace_not_connected",
  marketplace_sample_queue_failed: "marketplace_sample_data_not_connected",
  admin_directory_failed: "admin_rpc_not_connected",
  security_overview_failed: "security_backend_not_connected",
  audit_search_failed: "audit_rpc_not_connected",
  role_change_failed: "role_writes_not_connected",
  session_revocation_failed: "session_revocation_not_connected",
};

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("code" in error)) return "";
  return typeof error.code === "string" ? error.code : "";
}

function throwRpcError(error: unknown, fallbackCode = "admin_rpc_failed"): never {
  const message = messageOf(error);
  if (message.includes("preview_sample_read_only")) {
    throw new AdminApiError(409, "preview_sample_read_only", "Preview sample records are read-only and cannot be approved or rejected.");
  }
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
  if (["PGRST202", "PGRST203"].includes(errorCode(error)) || /could not find the (function|table)/i.test(message)) {
    const code = RPC_UNAVAILABLE_CODES[fallbackCode] ?? "admin_rpc_not_connected";
    throw new AdminApiError(503, code, "The required admin database function is not connected to this environment. No substitute data was returned.");
  }
  throw new AdminApiError(502, fallbackCode, "The admin service could not complete the request. No substitute data was returned.");
}

export type MarketplaceQueueResult = {
  rows: Record<string, unknown>[];
  source: "live" | "preview_sample";
  readOnly: boolean;
};

export async function getMarketplaceQueue(context: AdminContext, kind: "creator" | "campaign"): Promise<MarketplaceQueueResult> {
  const liveResult = context.production
    ? await context.client.schema("public").rpc("production_admin_review_queue", { p_kind: kind })
    : await context.client.schema("admin").rpc("marketplace_review_queue", { p_kind: kind });

  if (!liveResult.error) {
    return {
      rows: Array.isArray(liveResult.data) ? liveResult.data as Record<string, unknown>[] : [],
      source: "live",
      readOnly: false,
    };
  }

  // Only the explicit missing-marketplace condition may use the isolated
  // Preview sample queue. Permission failures and unexpected RPC errors
  // remain visible and never fall back to synthetic records.
  try {
    throwRpcError(liveResult.error, "marketplace_queue_failed");
  } catch (error) {
    if (context.production || !(error instanceof AdminApiError) || error.code !== "marketplace_not_connected") {
      throw error;
    }
  }

  const sampleResult = await context.client.schema("admin").rpc("preview_sample_marketplace_queue", { p_kind: kind });
  if (sampleResult.error) throwRpcError(sampleResult.error, "marketplace_sample_queue_failed");
  return {
    rows: Array.isArray(sampleResult.data) ? sampleResult.data as Record<string, unknown>[] : [],
    source: "preview_sample",
    readOnly: true,
  };
}

export async function decideMarketplace(context: AdminContext, input: {
  kind: "creator" | "campaign";
  id: string;
  action: "approve" | "reject";
  reason: string | null;
}): Promise<void> {
  const args = { p_kind: input.kind, p_id: input.id, p_action: input.action, p_reason: input.reason };
  if (!context.production) {
    const guard = await context.client.schema("admin").rpc("guard_marketplace_review_target", {
      p_kind: input.kind,
      p_id: input.id,
      p_action: input.action,
    });
    if (guard.error) throwRpcError(guard.error, "marketplace_decision_failed");
  }
  const result = context.production
    ? await context.client.schema("public").rpc("production_admin_review_decision", args)
    : await context.client.schema("admin").rpc("marketplace_review_decision", args);
  if (result.error) throwRpcError(result.error, "marketplace_decision_failed");
}

export async function getAdminDirectory(context: AdminContext): Promise<Record<string, unknown>> {
  if (!context.production) {
    const result = await context.client.schema("admin").rpc("admin_directory");
    if (result.error) throwRpcError(result.error, "admin_directory_failed");
    return (result.data && typeof result.data === "object" ? result.data : {}) as Record<string, unknown>;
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
    invitations_supported: false,
    role_writes_supported: false,
  };
}

export async function getSecurityOverview(context: AdminContext): Promise<Record<string, unknown>> {
  if (context.production) {
    throw new AdminApiError(503, "security_backend_not_connected", "The Production security read RPC is not available; no security records were substituted.");
  }
  const result = await context.client.schema("admin").rpc("admin_security_overview");
  if (result.error) throwRpcError(result.error, "security_overview_failed");
  return (result.data && typeof result.data === "object" ? result.data : {}) as Record<string, unknown>;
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
  return (result.data && typeof result.data === "object" ? result.data : {}) as Record<string, unknown>;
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

export async function revokeAdminSession(context: AdminContext, sessionId: string, reason: string): Promise<void> {
  if (context.production) {
    throw new AdminApiError(503, "session_revocation_not_connected", "Session revocation requires a reviewed Production RPC; no direct table mutation was attempted.");
  }
  const result = await context.client.schema("admin").rpc("admin_revoke_session", {
    p_session_id: sessionId,
    p_reason: reason || null,
  });
  if (result.error) throwRpcError(result.error, "session_revocation_failed");
}
