import { checkDatabaseHealth } from "./db/health";
import { assertAdminDatabaseTarget, AdminTargetError } from "./admin-database-target";
import {
  AdminApiError,
  adminErrorResponse,
  adminJson,
  adminUnavailable,
  dateParam,
  dateRange,
  integerParam,
  readAdminJson,
  requireAdminPermission,
  stringParam,
  textParam,
  uuidParam,
  type AdminContext,
} from "./admin-api";
import {
  decideReport,
  getAnalytics,
  getSettings,
  listBrands,
  listCollaborations,
  listNotifications,
  listReports,
  listUsers,
  revokeUserSessions,
  saveSettings,
  searchAppAudit,
} from "./admin-marketplace-service";
import {
  decideMarketplace,
  getAdminDirectory,
  getMarketplaceQueue,
  getSecurityOverview,
  revokeAdminSession,
  searchSupabaseAudit,
  setAdminRole,
  type MarketplaceQueueResult,
} from "./admin-supabase-service";
import {
  isAdminRouteModuleId,
  type AdminModuleId,
  type AdminRouteModuleId,
} from "@/shared/admin-modules";

const PERMISSIONS: Record<AdminRouteModuleId, string> = {
  overview: "dashboard.view",
  review: "creators.review",
  creators: "creators.review",
  campaigns: "campaigns.review",
  collaborations: "campaigns.read",
  brands: "brands.read",
  agencies: "crm.read",
  users: "users.read",
  reports: "moderation.read",
  analytics: "analytics.read",
  admins: "admins.read",
  security: "security.read",
  audit: "audit.read",
  notifications: "notifications.manage",
  settings: "site_config.read",
  health: "dashboard.view",
};

const UNAVAILABLE_CODES = new Set([
  "database_not_configured",
  "database_target_not_allowed",
  "database_schema_not_connected",
  "marketplace_not_connected",
  "marketplace_sample_data_not_connected",
  "security_backend_not_connected",
  "audit_rpc_not_connected",
  "admin_rpc_not_connected",
  "role_writes_not_connected",
  "session_revocation_not_connected",
  "agency_schema_not_available",
  "notification_retry_not_supported",
]);

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  if ("code" in error && typeof error.code === "string") return error.code;
  if ("cause" in error) return errorCode(error.cause);
  return "";
}

/** Identify only schema/shape mismatches, never a failed authorization query. */
function isMissingAppSchemaError(error: unknown): boolean {
  return ["42P01", "42703", "42883"].includes(errorCode(error));
}

const APP_SCHEMA_UNAVAILABLE_MESSAGE = "The application database schema is not connected to this environment. No substitute data was returned.";

export type AdminRouteDependencies = {
  requireAdminPermission: typeof requireAdminPermission;
  decideReport: typeof decideReport;
  getAnalytics: typeof getAnalytics;
  getSettings: typeof getSettings;
  listBrands: typeof listBrands;
  listCollaborations: typeof listCollaborations;
  listNotifications: typeof listNotifications;
  listReports: typeof listReports;
  listUsers: typeof listUsers;
  revokeUserSessions: typeof revokeUserSessions;
  saveSettings: typeof saveSettings;
  searchAppAudit: typeof searchAppAudit;
  decideMarketplace: typeof decideMarketplace;
  getAdminDirectory: typeof getAdminDirectory;
  getMarketplaceQueue: typeof getMarketplaceQueue;
  getSecurityOverview: typeof getSecurityOverview;
  revokeAdminSession: typeof revokeAdminSession;
  searchSupabaseAudit: typeof searchSupabaseAudit;
  setAdminRole: typeof setAdminRole;
  checkDatabaseHealth: typeof checkDatabaseHealth;
  assertAdminDatabaseTarget: typeof assertAdminDatabaseTarget;
};

const defaultDependencies: AdminRouteDependencies = {
  requireAdminPermission,
  decideReport,
  getAnalytics,
  getSettings,
  listBrands,
  listCollaborations,
  listNotifications,
  listReports,
  listUsers,
  revokeUserSessions,
  saveSettings,
  searchAppAudit,
  decideMarketplace,
  getAdminDirectory,
  getMarketplaceQueue,
  getSecurityOverview,
  revokeAdminSession,
  searchSupabaseAudit,
  setAdminRole,
  checkDatabaseHealth,
  assertAdminDatabaseTarget,
};

function payload(module: AdminModuleId, rows: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  return {
    module,
    status: rows.length ? "ready" as const : "empty" as const,
    capability: "connected" as const,
    rows,
    ...extra,
  };
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function auditCsv(rows: Record<string, unknown>[]): string {
  const columns = ["id", "occurred_at", "actor_user_id", "action", "resource_type", "resource_id", "outcome", "source"];
  return [columns.join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\r\n");
}

/** Expose only privacy-safe audit metadata, never reasons, diffs or payloads. */
function normalizeAuditRows(value: unknown, source: "app" | "preview"): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    const pick = (...keys: string[]) => {
      for (const key of keys) if (row[key] !== undefined && row[key] !== null) return row[key];
      return null;
    };
    return [{
      id: row.id ?? null,
      occurred_at: row.occurred_at ?? row.created_at ?? null,
      actor_type: row.actor_type ?? null,
      actor_user_id: pick("actor_user_id", "actor_auth_user_id"),
      action: row.action ?? null,
      resource_type: pick("resource_type", "entity_type", "entity"),
      resource_id: pick("resource_id", "entity_id"),
      outcome: row.outcome ?? null,
      source,
    }];
  });
}

async function auditResult(context: AdminContext, url: URL, exportCsv = false, deps: AdminRouteDependencies = defaultDependencies): Promise<Response | Record<string, unknown>> {
  const query = stringParam(url.searchParams.get("q"), "").slice(0, 120);
  const action = stringParam(url.searchParams.get("action"), "").slice(0, 100);
  const fromDate = dateParam(url.searchParams.get("from"), "from");
  const toDate = dateParam(url.searchParams.get("to"), "to");
  const range = fromDate || toDate ? dateRange(fromDate, toDate) : { from: null, to: null };
  const limit = integerParam(url.searchParams.get("limit"), 50, 1, 100);
  const offset = integerParam(url.searchParams.get("offset"), 0, 0, 100000);
  const input = {
    query,
    action,
    from: range.from?.toISOString() ?? null,
    to: range.to?.toISOString() ?? null,
    limit,
    offset,
  };
  const appInput = { query, action, from: range.from, to: range.to, limit, offset };
  const result = context.production
    ? await deps.searchAppAudit(appInput)
    : await deps.searchSupabaseAudit(context, input);
  const source = context.production ? "app" as const : "preview" as const;
  const rows = normalizeAuditRows(result.rows, source);
  const total = Number(result.total ?? rows.length);
  if (!Number.isSafeInteger(total) || total < 0) throw new AdminApiError(502, "audit_search_failed", "The audit service returned an invalid result count.");
  if (exportCsv) {
    const remaining = Math.max(0, total - offset);
    if (remaining > 10_000) throw new AdminApiError(400, "export_too_large", "Export is limited to 10,000 rows. Narrow the audit filters and try again.");
    const allRows: Record<string, unknown>[] = [...rows];
    let nextOffset = offset + rows.length;
    while (allRows.length < remaining && nextOffset < offset + 10_000) {
      const next = context.production
        ? await deps.searchAppAudit({ ...appInput, offset: nextOffset })
        : await deps.searchSupabaseAudit(context, { ...input, offset: nextOffset });
      const nextRows = normalizeAuditRows(next.rows, source);
      if (!nextRows.length) break;
      allRows.push(...nextRows);
      nextOffset += nextRows.length;
    }
    if (allRows.length < remaining) throw new AdminApiError(400, "export_too_large", "The audit export could not be completed within the safety limit. Narrow the filters and try again.");
    return new Response(auditCsv(allRows), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=\"yaarlink-audit.csv\"",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  }
  return {
    module: "audit",
    status: rows.length ? "ready" : "empty",
    capability: "connected",
    rows,
    pagination: { page: Math.floor(offset / limit) + 1, pageSize: limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    data: { query, action, from: input.from, to: input.to },
  };
}

async function healthResult(context: AdminContext, deps: AdminRouteDependencies = defaultDependencies): Promise<Record<string, unknown>> {
  // Do not let the health probe create or reuse an app pool for an unapproved
  // database target, even though the probe itself is read-only.
  deps.assertAdminDatabaseTarget();
  const database = await deps.checkDatabaseHealth();
  const [auth, rest] = await Promise.all([
    context.client.auth.getUser(context.token),
    context.client.schema("public").rpc("first_admin_setup_available"),
  ]);
  const authOk = !auth.error && Boolean(auth.data.user);
  const restOk = !rest.error;
  const ok = database.ok && authOk && restOk;
  return {
    ok,
    checkedAt: new Date().toISOString(),
    database,
    auth: { ok: authOk, checkedAt: new Date().toISOString(), error: authOk ? null : "Supabase Auth could not verify the admin session." },
    rest: { ok: restOk, checkedAt: new Date().toISOString(), error: restOk ? null : "The Supabase REST schema probe failed." },
  };
}

async function overviewResult(context: AdminContext, url: URL, deps: AdminRouteDependencies = defaultDependencies): Promise<Record<string, unknown>> {
  const from = dateParam(url.searchParams.get("from"), "from");
  const to = dateParam(url.searchParams.get("to"), "to");
  const range = dateRange(from, to);
  const marketplace: Record<string, unknown> = { status: "unavailable", capability: "unavailable" };
  const queueRows: Record<string, Record<string, unknown>[]> = { creators: [], campaigns: [] };
  const queueResults: Partial<Record<"creators" | "campaigns", MarketplaceQueueResult>> = {};
  const queueErrors: string[] = [];
  for (const [key, kind] of [["creators", "creator"], ["campaigns", "campaign"]] as const) {
    try {
      const result = await deps.getMarketplaceQueue(context, kind);
      queueResults[key] = result;
      queueRows[key] = result.rows;
    } catch (error) {
      if (error instanceof AdminApiError && UNAVAILABLE_CODES.has(error.code)) {
        queueErrors.push(error.publicMessage);
      } else if (error instanceof AdminApiError && error.status === 403) {
        queueErrors.push("Your role does not allow marketplace review queues.");
      } else {
        throw error;
      }
    }
  }

  const availableQueues = Object.values(queueResults).filter((result): result is MarketplaceQueueResult => Boolean(result));
  if (availableQueues.length) {
    const sampleSource = availableQueues.some((result) => result.source === "preview_sample");
    marketplace.status = sampleSource ? "sample" : queueErrors.length ? "partial" : "ready";
    marketplace.capability = sampleSource || queueErrors.length ? "partial" : "connected";
    marketplace.source = sampleSource ? "preview_sample" : "live";
    marketplace.readOnly = sampleSource;
    marketplace.creators = queueRows.creators;
    marketplace.campaigns = queueRows.campaigns;
    if (sampleSource) marketplace.message = "Preview Sample Data — Read Only. These synthetic records are not live marketplace data.";
    else if (queueErrors.length) marketplace.message = queueErrors.join(" ");
  } else if (queueErrors.length) {
    marketplace.message = queueErrors.join(" ");
  }

  let app: Record<string, unknown> = { status: "unavailable", capability: "unavailable" };
  try {
    deps.assertAdminDatabaseTarget();
    const [analytics, activity] = await Promise.all([
      deps.getAnalytics(range.from, range.to),
      deps.searchAppAudit({ query: "", action: "", from: range.from, to: range.to, limit: 8, offset: 0 }),
    ]);
    app = { status: "ready", capability: "connected", analytics, activity: normalizeAuditRows(activity.rows, "app"), activityTotal: activity.total };
  } catch (error) {
    if (error instanceof AdminTargetError || (error instanceof AdminApiError && UNAVAILABLE_CODES.has(error.code)) || isMissingAppSchemaError(error)) {
      app.message = isMissingAppSchemaError(error) ? APP_SCHEMA_UNAVAILABLE_MESSAGE : error instanceof Error ? error.message : "The app analytics schema is not connected.";
    } else {
      throw error;
    }
  }

  const totals = app.analytics && typeof app.analytics === "object" ? (app.analytics as { totals?: Record<string, number> }).totals : undefined;
  const summary = [
    { label: "Creators in range", value: totals?.creators ?? null, detail: "Calculated from creator records" },
    { label: "Campaigns in range", value: totals?.campaigns ?? null, detail: "Calculated from campaign records" },
    { label: "Applications in range", value: totals?.applications ?? null, detail: "Actual application records" },
    { label: "Open review queue", value: queueErrors.length || marketplace.source === "preview_sample" ? null : queueRows.creators.filter((row) => row.status === "pending").length + queueRows.campaigns.filter((row) => row.status === "pending").length, detail: marketplace.source === "preview_sample" ? "Preview samples are read-only, not operational queue counts" : queueErrors.length ? "Queue window unavailable" : "Returned review queue rows" },
  ];
  const marketplaceReady = ["ready", "sample", "partial"].includes(String(marketplace.status));
  const ready = marketplaceReady || app.status === "ready";
  return {
    module: "overview",
    status: ready ? "ready" : "unavailable",
    capability: marketplace.status === "ready" && app.status === "ready" ? "connected" : ready ? "partial" : "unavailable",
    message: ready ? undefined : "No connected marketplace or app analytics backend is available.",
    rows: Array.isArray(app.activity) ? app.activity as Record<string, unknown>[] : [],
    summary,
    data: { marketplace, app, range: { from: range.from.toISOString().slice(0, 10), to: new Date(range.to.getTime() - 1).toISOString().slice(0, 10) } },
  };
}

async function getModule(context: AdminContext, module: AdminModuleId, url: URL, deps: AdminRouteDependencies = defaultDependencies): Promise<Response | Record<string, unknown>> {
  switch (module) {
    case "overview": return overviewResult(context, url, deps);
    case "creators":
    case "campaigns": {
      const result = await deps.getMarketplaceQueue(context, module === "creators" ? "creator" : "campaign");
      const sample = result.source === "preview_sample";
      return payload(module, result.rows, {
        capability: sample ? "partial" : "connected",
        source: result.source,
        readOnly: result.readOnly,
        message: sample ? "Preview Sample Data — Read Only. These synthetic records are for UI testing and are not live marketplace records." : undefined,
        data: { queueLimit: 200, sourceLabel: sample ? "Preview Sample Data — Read Only" : "Live marketplace data" },
      });
    }
    case "collaborations":
      return payload(module, await deps.listCollaborations(), { data: { applications_are_proposals: true, deliverables_supported: false, payments_supported: false, separate_deals_supported: false } });
    case "brands": return payload(module, await deps.listBrands());
    case "agencies": return adminUnavailable(module, "Agency management requires a dedicated agency schema. CRM contacts have not been relabelled as agencies.", "agency_schema_not_available");
    case "users": return payload(module, await deps.listUsers(), { data: { session_revocation_supported: true, account_suspension_supported: false } });
    case "reports": {
      const result = await deps.listReports();
      return payload(module, result.rows, { data: { history: result.history, evidence_attachments_supported: false } });
    }
    case "analytics": {
      const range = dateRange(dateParam(url.searchParams.get("from"), "from"), dateParam(url.searchParams.get("to"), "to"));
      const result = await deps.getAnalytics(range.from, range.to);
      if (url.searchParams.get("format") === "csv") {
        const columns = ["day", "metric", "value"];
        const csv = [columns.join(","), ...result.series.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\r\n");
        return new Response(csv, { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=\"yaarlink-analytics.csv\"", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
      }
      return payload(module, result.series, {
        summary: Object.entries(result.totals).map(([label, value]) => ({ label: label[0].toUpperCase() + label.slice(1), value })),
        data: { range: result.range, export_supported: true },
      });
    }
    case "admins": {
      const result = await deps.getAdminDirectory(context);
      const profiles = Array.isArray(result.profiles) ? result.profiles as Record<string, unknown>[] : [];
      return payload(module, profiles, { status: profiles.length ? "ready" : "empty", data: result });
    }
    case "security": {
      const result = await deps.getSecurityOverview(context);
      const sessions = Array.isArray(result.sessions) ? result.sessions as Record<string, unknown>[] : [];
      return payload(module, sessions, { status: sessions.length ? "ready" : "empty", data: result });
    }
    case "audit": return auditResult(context, url, false, deps);
    case "notifications":
      return payload(module, await deps.listNotifications(), { data: { delivery_retry_supported: false, delivery_tracking: "not_available" } });
    case "settings": {
      const result = await deps.getSettings();
      return { module, status: "ready", capability: "connected", rows: [], data: result };
    }
    case "health": {
      const result = await healthResult(context, deps);
      return { module, status: "ready", capability: result.ok ? "connected" : "partial", rows: [], data: result, message: result.ok ? undefined : "One or more health probes are degraded; inspect the individual checks." };
    }
  }
}

async function mutateModule(context: AdminContext, module: AdminRouteModuleId, body: Record<string, unknown>, deps: AdminRouteDependencies = defaultDependencies): Promise<Record<string, unknown>> {
  const action = textParam(body.action, "action", 60, true);
  if (module === "review") {
    const kind = textParam(body.kind, "kind", 20, true);
    if (kind !== "creator" && kind !== "campaign") throw new AdminApiError(400, "invalid_kind", "Choose creator or campaign review.");
    const decision = textParam(body.decision, "decision", 20, true);
    if (decision !== "approve" && decision !== "reject") throw new AdminApiError(400, "invalid_decision", "Choose approve or reject.");
    const id = uuidParam(body.id, "record ID");
    const reason = textParam(body.reason, "reason", 1000);
    if (decision === "reject" && !reason) throw new AdminApiError(400, "reason_required", "A reason is mandatory for rejection.");
    await deps.decideMarketplace(context, { kind, id, action: decision, reason: decision === "reject" ? reason : null });
    return { ok: true, message: "Review saved in the selected marketplace database. The existing server-side RPC recorded the decision and audit event." };
  }
  if (module === "reports" && action === "decide") {
    const id = uuidParam(body.id, "report ID");
    const decision = textParam(body.decision, "decision", 20, true);
    const note = textParam(body.note, "note", 1000, true);
    const updated = await deps.decideReport(context, id, decision, note);
    return { ok: true, message: "Moderation decision saved and audited.", report: updated };
  }
  if (module === "settings" && action === "save") {
    const policy = await deps.saveSettings(context, body.policy);
    return { ok: true, message: "Campaign expiry settings saved and audited.", policy };
  }
  if (module === "users" && action === "revoke_sessions") {
    const id = uuidParam(body.id, "user ID");
    const result = await deps.revokeUserSessions(context, id);
    return { ok: true, message: result.revoked ? `${result.revoked} active account session(s) revoked and audited.` : "The account has no active sessions to revoke.", ...result };
  }
  if (module === "admins" && action === "set_role") {
    const userId = uuidParam(body.userId, "administrator ID");
    const role = textParam(body.role, "role", 80, true);
    const roleAction = textParam(body.roleAction, "role action", 20, true);
    if (roleAction !== "grant" && roleAction !== "revoke") throw new AdminApiError(400, "invalid_action", "Choose grant or revoke.");
    const reason = textParam(body.reason, "reason", 1000);
    await deps.setAdminRole(context, { userId, role, action: roleAction, reason });
    return { ok: true, message: "Role assignment changed and audited." };
  }
  if (module === "security" && action === "revoke_session") {
    const sessionId = uuidParam(body.sessionId, "session ID");
    const reason = textParam(body.reason, "reason", 500);
    await deps.revokeAdminSession(context, sessionId, reason);
    return { ok: true, message: "Admin session revoked in the security registry and audited." };
  }
  if (module === "notifications") {
    throw new AdminApiError(503, "notification_retry_not_supported", "Notification delivery retries are not supported because no delivery worker or delivery log is connected.");
  }
  throw new AdminApiError(400, "unsupported_action", "This module does not support the requested operation.");
}

export async function handleAdminRequest(request: Request, moduleValue: string, deps: AdminRouteDependencies = defaultDependencies): Promise<Response> {
  if (!isAdminRouteModuleId(moduleValue)) return adminJson({ error: "Unknown admin module.", code: "unknown_module" }, 404);
  const routeModule = moduleValue;
  try {
    if (request.method === "GET") {
      const context = await deps.requireAdminPermission(request, PERMISSIONS[routeModule]);
      if (routeModule === "audit" && new URL(request.url).searchParams.get("format") === "csv") {
        return await auditResult(context, new URL(request.url), true, deps) as Response;
      }
      if (routeModule === "review") throw new AdminApiError(405, "method_not_allowed", "Review decisions require a mutation request.");
      const result = await getModule(context, routeModule, new URL(request.url), deps);
      return result instanceof Response ? result : adminJson(result);
    }
    if (request.method !== "POST" && request.method !== "PUT" && request.method !== "PATCH" && request.method !== "DELETE") {
      throw new AdminApiError(405, "method_not_allowed", "This admin operation does not support that method.");
    }
    // Parse once to select the operation-specific permission, then pass the
    // same validated context to the allowlisted mutation.
    const body = await readAdminJson(request);
    let permission = PERMISSIONS[routeModule];
    if (routeModule === "review") {
      const kind = body.kind;
      const decision = body.decision;
      if (kind === "creator") permission = decision === "approve" ? "creators.approve" : "creators.review";
      if (kind === "campaign") permission = decision === "approve" ? "campaigns.publish" : "campaigns.review";
    } else if (routeModule === "reports") permission = "moderation.act";
    else if (routeModule === "settings") permission = "site_config.manage";
    else if (routeModule === "users") permission = "users.manage";
    else if (routeModule === "admins") permission = "roles.manage";
    else if (routeModule === "security") permission = "security.manage";
    const context = await deps.requireAdminPermission(request, permission);
    const result = await mutateModule(context, routeModule, body, deps);
    return adminJson(result);
  } catch (error) {
    const unavailableStatus = request.method === "GET" ? 200 : 503;
    if (error instanceof AdminTargetError) {
      return adminJson(adminUnavailable(routeModule, error.message, error.code), unavailableStatus);
    }
    if (isMissingAppSchemaError(error)) {
      return adminJson(adminUnavailable(routeModule, APP_SCHEMA_UNAVAILABLE_MESSAGE, "database_schema_not_connected"), unavailableStatus);
    }
    if (error instanceof AdminApiError && UNAVAILABLE_CODES.has(error.code)) {
      return adminJson(adminUnavailable(routeModule, error.publicMessage, error.code), unavailableStatus);
    }
    return adminErrorResponse(request, error, routeModule);
  }
}
