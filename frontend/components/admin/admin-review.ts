import {
  ADMIN_MODULE_BY_ID,
  ADMIN_MODULE_DEFINITIONS,
  type AdminModuleId,
} from "../../../shared/admin-modules.ts";

export { ADMIN_MODULE_DEFINITIONS } from "../../../shared/admin-modules.ts";

export type AdminRow = Record<string, unknown>;
export type ReviewKind = "creator" | "campaign";
export type ReviewAction = "approve" | "reject";
export type AdminSection = (typeof ADMIN_MODULE_DEFINITIONS)[number]["label"];

/** Every item is a real module; no navigation label is a queue alias. */
export const ADMIN_SECTIONS = ADMIN_MODULE_DEFINITIONS.map((definition) => definition.label) as AdminSection[];
export const CREATOR_TABS = ["all", "pending", "approved", "rejected", "suspended", "incomplete"] as const;
export const CAMPAIGN_TABS = ["all", "pending", "open", "rejected", "paused", "closed", "expired"] as const;
export const QUEUE_ROW_LIMIT = 200;

export type AdminCapability = "connected" | "partial" | "unsupported" | "unavailable";
export type AdminModuleStatus = "ready" | "empty" | "unavailable" | "error";
export type AdminModuleFilters = { query: string; tab: string; from: string; to: string; page: number; verification?: string; sort?: string };
export type AdminSummaryItem = {
  label: string;
  value: string | number | null;
  detail?: string;
  tone?: "green" | "terracotta" | "sun" | "muted";
};
export type AdminModulePayload = {
  module: AdminModuleId;
  status: AdminModuleStatus;
  capability: AdminCapability;
  message?: string;
  code?: string;
  rows: AdminRow[];
  summary?: AdminSummaryItem[];
  filters?: { statuses?: string[]; actions?: string[] };
  pagination?: { page: number; pageSize: number; total: number; totalPages: number };
  data?: Record<string, unknown>;
};

/** Safe public error codes that have a capability state, not a generic 500. */
export const ADMIN_CAPABILITY_ERROR_CODES = new Set([
  "admin_permission_denied",
  "aal2_required",
  "admin_auth_required",
  "admin_auth_invalid",
  "admin_auth_not_configured",
  "admin_environment_mismatch",
  "admin_authorization_backend_failed",
  "database_not_configured",
  "database_target_not_allowed",
  "database_schema_not_connected",
  "marketplace_not_connected",
  "security_backend_not_connected",
  "audit_rpc_not_connected",
  "admin_rpc_not_connected",
  "admin_directory_capability_unknown",
  "admin_schema_not_exposed",
  "admin_backend_unavailable",
  "role_writes_not_connected",
  "agency_schema_not_available",
  "notification_retry_not_supported",
  "session_revocation_not_supported",
]);

export function adminSectionId(section: AdminSection): AdminModuleId {
  const definition = ADMIN_MODULE_DEFINITIONS.find((item) => item.label === section);
  if (!definition) throw new Error(`Unknown admin module: ${section}`);
  return definition.id;
}

export function adminSectionFromId(id: AdminModuleId): AdminSection {
  return ADMIN_MODULE_BY_ID[id].label;
}

export function textValue(row: AdminRow, key: string): string {
  const value = row[key];
  return value === null || value === undefined ? "" : String(value);
}

export function recordTitle(row: AdminRow, kind: ReviewKind): string {
  return textValue(row, kind === "creator" ? "display_name" : "title") || `Untitled ${kind}`;
}

export function recordSubtitle(row: AdminRow, kind: ReviewKind): string {
  const primary = kind === "creator"
    ? textValue(row, "platform") || textValue(row, "category")
    : textValue(row, "business_name") || textValue(row, "category");
  const secondary = kind === "creator"
    ? textValue(row, "category") || textValue(row, "location")
    : textValue(row, "description") || textValue(row, "location");
  return [primary, secondary].filter((value, index, values) => value && values.indexOf(value) === index).join(" · ") || "No additional queue details";
}

export function filterQueue(rows: AdminRow[], tab: string, query: string): AdminRow[] {
  const normalizedQuery = query.trim().toLowerCase();
  return rows.filter((row) => {
    const matchesTab = tab === "all" || textValue(row, "status") === tab;
    const matchesQuery = !normalizedQuery || JSON.stringify(row).toLowerCase().includes(normalizedQuery);
    return matchesTab && matchesQuery;
  });
}

export function filterRecords(rows: AdminRow[], tab: string, query: string, statusKey = "status"): AdminRow[] {
  const normalizedQuery = query.trim().toLowerCase();
  return rows.filter((row) => {
    const matchesTab = tab === "all" || !tab || textValue(row, statusKey) === tab;
    const matchesQuery = !normalizedQuery || JSON.stringify(row).toLowerCase().includes(normalizedQuery);
    return matchesTab && matchesQuery;
  });
}

export function queueCounts(rows: AdminRow[]) {
  return {
    returned: rows.length,
    pending: rows.filter((row) => textValue(row, "status") === "pending").length,
    approved: rows.filter((row) => ["approved", "open"].includes(textValue(row, "status"))).length,
    rejected: rows.filter((row) => textValue(row, "status") === "rejected").length,
  };
}

export function tabLabel(tab: string): string {
  return tab === "all" ? "All records" : tab.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

export function statusTone(status: string): "green" | "amber" | "red" | "neutral" {
  if (["approved", "open", "active", "verified", "resolved", "success", "ok", "connected"].includes(status)) return "green";
  if (["pending", "incomplete", "paused", "expired", "queued", "reviewing", "degraded", "partial"].includes(status)) return "amber";
  if (["rejected", "suspended", "failed", "dismissed", "error", "unavailable"].includes(status)) return "red";
  return "neutral";
}

export function decisionValidationError(
  row: AdminRow | null,
  action: ReviewAction,
  reason: string,
): string | null {
  if (!row) return "Select a queue record before making a review decision.";
  if (textValue(row, "status") !== "pending") return "This record is no longer pending. Refresh the queue before deciding.";
  if (action === "reject") {
    if (!reason.trim()) return "A reason is mandatory for rejection.";
    if (reason.trim().length > 1000) return "Rejection reasons must be 1,000 characters or fewer.";
  }
  return null;
}

const fieldLabels: Record<string, string> = {
  id: "Record ID",
  display_name: "Creator name",
  title: "Campaign title",
  business_name: "Business",
  status: "Status",
  verification_status: "Verification",
  platform: "Platform",
  category: "Category",
  followers: "Followers",
  location: "Location",
  instagram: "Instagram",
  youtube: "YouTube",
  profile_url: "Profile URL",
  bio: "Biography",
  description: "Description",
  budget: "Budget",
  language: "Language",
  format: "Format",
  website: "Website",
  expires_at: "Expires at",
  created_at: "Created at",
  name: "Name",
  email: "Email",
  role: "Role",
  quote_amount: "Proposed quote (INR)",
  proposed_timeline_days: "Proposed timeline (days)",
  proposed_timeline: "Proposed timeline",
  decision_note: "Decision note",
  reason: "Reason",
  details: "Report details",
  admin_note: "Moderation note",
  resolved_at: "Resolved at",
  target_type: "Target type",
  target_id: "Target ID",
  target_title: "Target",
  campaign_title: "Campaign",
  creator_name: "Creator",
  application_status: "Application status",
  read_at: "Read at",
  kind: "Kind",
  actor_name: "Actor",
  session_id: "Session ID",
  last_seen_at: "Last seen",
  revoked_at: "Revoked at",
  event_type: "Event",
  severity: "Severity",
  action: "Action",
  resource_type: "Resource type",
  resource_id: "Resource ID",
  outcome: "Outcome",
  occurred_at: "Occurred at",
  request_id: "Request ID",
  default_expiry_days: "Default expiry (days)",
  max_expiry_days: "Maximum expiry (days)",
};

export function formatRecordValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (["followers", "budget", "quote_amount"].includes(key) && typeof value === "number") return value.toLocaleString("en-IN");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function recordFields(row: AdminRow, allowedKeys?: readonly string[]): { key: string; label: string; value: string }[] {
  const entries = allowedKeys
    ? allowedKeys.filter((key) => Object.prototype.hasOwnProperty.call(row, key)).map((key) => [key, row[key]] as const)
    : Object.entries(row);
  return entries.map(([key, value]) => ({
    key,
    label: fieldLabels[key] ?? key.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()),
    value: formatRecordValue(key, value),
  }));
}

/** CSV is generated only from an authorized server response. */
export function adminRowsToCsv(rows: AdminRow[], columns: readonly string[]): string {
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return [columns.join(","), ...rows.map((row) => columns.map((column) => escape(row[column])).join(","))].join("\r\n");
}
