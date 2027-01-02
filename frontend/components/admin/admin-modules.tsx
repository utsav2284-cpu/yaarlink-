"use client";

import { useState, type ReactNode } from "react";
import { ADMIN_MODULE_BY_ID, type AdminModuleId } from "@/shared/admin-modules";
import {
  ConfirmationDialog,
  DetailDrawer,
  EmptyState,
  Feedback,
  LoadingSkeleton,
  PageHeading,
  QueueTable,
  SearchInput,
  SectionCard,
  StatCard,
  StatusBadge,
  Tabs,
} from "./admin-ui";
import {
  ADMIN_CAPABILITY_ERROR_CODES,
  filterRecords,
  recordFields,
  tabLabel,
  textValue,
  type AdminModuleFilters,
  type AdminModulePayload,
  type AdminRow,
  type AdminSection,
  type ReviewKind,
} from "./admin-review";
import { downloadAdminCsv, saveBlob } from "./admin-api";
import { AgencyManagementView } from "./agency-management";
import styles from "./admin.module.css";

export const EMPTY_MODULE_FILTERS: AdminModuleFilters = { query: "", tab: "all", from: "", to: "", page: 1 };

type ModuleViewProps = {
  section: AdminModuleId;
  payload?: AdminModulePayload;
  loading: boolean;
  error?: string;
  errorCode?: string;
  busy: boolean;
  filters: AdminModuleFilters;
  onFiltersChange: (filters: AdminModuleFilters) => void;
  onApplyFilters: (filters: AdminModuleFilters) => void;
  onRetry: () => void;
  onMutation: (module: AdminModuleId, body: Record<string, unknown>) => Promise<unknown>;
  onReview: (row: AdminRow, kind: ReviewKind) => void;
  onNavigateModule: (section: AdminModuleId) => void;
};

type Column = { key: string; label: string; render?: (row: AdminRow) => ReactNode };

const TITLES: Record<AdminModuleId, string> = {
  overview: "Operations overview",
  creators: "Creator review",
  campaigns: "Campaign review",
  collaborations: "Collaborations & deals",
  brands: "Brand directory",
  agencies: "Agency management",
  users: "User accounts",
  reports: "Reports & moderation",
  analytics: "Marketplace analytics",
  admins: "Administrators & roles",
  security: "Security & MFA",
  audit: "Audit logs",
  notifications: "Notification history",
  settings: "Platform settings",
  health: "System health",
};

const DESCRIPTIONS: Record<AdminModuleId, string> = {
  overview: "A date-bounded view of the real records and service signals available to this admin session.",
  creators: "Search creator profiles and use the existing authorized marketplace review workflow.",
  campaigns: "Search campaign briefs and use the existing authorized approval or rejection workflow.",
  collaborations: "Application records and commercial proposals only. Separate deals, deliverables and payments are not inferred.",
  brands: "Brand profiles and their linked account details from the application database.",
  agencies: "Manage real agency profiles, membership, verification, relationships and private document metadata. Platform roles remain separate.",
  users: "Account directory with verification state and supported session controls.",
  reports: "Review real reports, evidence fields and previous moderation decisions.",
  analytics: "Aggregates are calculated from records in the selected date range; no synthetic rollups are used.",
  admins: "Live administrator profiles, role assignments and invitations where authorized.",
  security: "MFA assurance, registered sessions and security signals without tokens or factor secrets.",
  audit: "Search privacy-safe audit metadata, page through results and export an authorized CSV.",
  notifications: "Actual in-app notification history. Delivery retries require a connected delivery worker.",
  settings: "Edit the campaign expiry policy with server-side validation and audit recording.",
  health: "Live database, schema, pool and Supabase probes. Failed checks remain visible.",
};

const ALLOWED_DETAIL_FIELDS: Partial<Record<AdminModuleId, readonly string[]>> = {
  collaborations: ["id", "campaign_title", "creator_name", "status", "quote_amount", "proposed_timeline_days", "proposed_timeline", "decision_note", "created_at", "updated_at"],
  brands: ["id", "name", "email", "phone", "status", "owner_name", "owner_email", "account_role", "created_at", "updated_at"],
  users: ["id", "name", "email", "role", "email_verified_at", "active_sessions", "created_at", "updated_at"],
  reports: ["id", "target_type", "target_title", "target_id", "reporter_name", "reporter_contact", "reason", "details", "status", "admin_note", "created_at", "resolved_at"],
  notifications: ["id", "campaign_title", "kind", "actor_name", "application_status", "read_at", "created_at", "user_name", "user_email"],
  audit: ["id", "occurred_at", "actor_user_id", "action", "resource_type", "resource_id", "outcome", "source"],
};

function objectData(payload: AdminModulePayload | undefined, key: string): Record<string, unknown> {
  const data = payload?.data;
  if (!data) return {};
  const value = data[key];
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function nestedObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function arrayData(payload: AdminModulePayload | undefined, key: string): AdminRow[] {
  const data = payload?.data;
  if (!data || !Array.isArray(data[key])) return [];
  return data[key] as AdminRow[];
}

function uniqueStatuses(rows: AdminRow[]): string[] {
  return [...new Set(rows.map((row) => textValue(row, "status")).filter(Boolean))].sort();
}

function rowKey(row: AdminRow, index: number): string {
  return textValue(row, "id") || `${index}`;
}

function GenericTable({ rows, columns, onView, viewLabel = "View details", emptyTitle = "No records in this view", emptyDescription = "Try another search or filter. Empty results do not create substitute records." }: { rows: AdminRow[]; columns: Column[]; onView?: (row: AdminRow) => void; viewLabel?: string; emptyTitle?: string; emptyDescription?: string }) {
  if (!rows.length) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <>
    <div className={styles.tableScroll}><table className={styles.dataTable}><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}{onView && <th><span className={styles.srOnly}>Actions</span></th>}</tr></thead><tbody>{rows.map((row, index) => <tr key={rowKey(row, index)}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : textValue(row, column.key) || "Not provided"}</td>)}{onView && <td className={styles.rowAction}><button type="button" onClick={() => onView(row)} aria-label={`${viewLabel} ${textValue(row, "name") || textValue(row, "title") || textValue(row, "id")}`}>{viewLabel}<span aria-hidden="true">›</span></button></td>}</tr>)}</tbody></table></div>
    <div className={styles.mobileQueueList}>{rows.map((row, index) => <article className={styles.mobileQueueCard} key={rowKey(row, index)}><div className={styles.mobileQueueTop}><div><h3>{textValue(row, "name") || textValue(row, "title") || textValue(row, "campaign_title") || textValue(row, "action") || `Record ${index + 1}`}</h3><p>{textValue(row, "email") || textValue(row, "status") || textValue(row, "resource_type") || "No additional details"}</p></div>{textValue(row, "status") && <StatusBadge status={textValue(row, "status")} />}</div><dl className={styles.mobileDetailList}>{columns.slice(0, 3).map((column) => <div key={column.key}><dt>{column.label}</dt><dd>{column.render ? column.render(row) : textValue(row, column.key) || "Not provided"}</dd></div>)}</dl>{onView && <button type="button" onClick={() => onView(row)}>{viewLabel}<span aria-hidden="true">→</span></button>}</article>)}</div>
  </>;
}

function FilterToolbar({ rows, filters, onChange, statuses, searchLabel, showTabs = true }: { rows: AdminRow[]; filters: AdminModuleFilters; onChange: (filters: AdminModuleFilters) => void; statuses: string[]; searchLabel: string; showTabs?: boolean }) {
  const items = [{ id: "all", label: "All records", count: rows.length }, ...statuses.map((status) => ({ id: status, label: tabLabel(status), count: rows.filter((row) => textValue(row, "status") === status).length }))];
  return <div className={styles.queueToolbar}><div className={styles.queueTabs}>{showTabs && <Tabs items={items} active={filters.tab} onChange={(tab) => onChange({ ...filters, tab, page: 1 })} label="Record status filters" />}</div><div className={styles.queueSearch}><SearchInput value={filters.query} onChange={(query) => onChange({ ...filters, query, page: 1 })} placeholder={`Search ${searchLabel}…`} label={`Search ${searchLabel}`} /></div><button type="button" className={styles.filterReset} onClick={() => onChange({ ...filters, query: "", tab: "all", page: 1 })}>Reset filters</button></div>;
}

function DateFilters({ filters, onChange, onApply }: { filters: AdminModuleFilters; onChange: (filters: AdminModuleFilters) => void; onApply: () => void }) {
  return <div className={styles.dateFilterBar}><label><span>From</span><input type="date" value={filters.from} onChange={(event) => onChange({ ...filters, from: event.target.value })} /></label><label><span>To</span><input type="date" value={filters.to} onChange={(event) => onChange({ ...filters, to: event.target.value })} /></label><button type="button" className={styles.buttonSecondary} onClick={onApply}>Apply dates</button>{(filters.from || filters.to) && <button type="button" className={styles.filterReset} onClick={() => onChange({ ...filters, from: "", to: "", page: 1 })}>Clear dates</button>}</div>;
}

function CapabilityState({ payload, onRetry }: { payload: AdminModulePayload; onRetry: () => void }) {
  const code = payload.code ?? "";
  const unsupported = payload.capability === "unsupported" || code === "agency_schema_not_available" || code === "notification_retry_not_supported" || code === "session_revocation_not_supported";
  const sessionRequired = ["admin_auth_required", "admin_auth_invalid", "aal2_required", "agency_secure_session_required"].includes(code);
  const permissionDenied = code === "admin_permission_denied";
  const configuration = code === "admin_environment_mismatch" || code === "admin_auth_not_configured";
  const title = sessionRequired ? "Secure session required" : permissionDenied ? "Permission denied" : unsupported ? "Capability not available" : configuration ? "Configuration unavailable" : "Backend not connected";
  const explanation = sessionRequired
    ? "Your secure session does not currently satisfy the admin authentication or AAL2 requirement."
    : permissionDenied
      ? "Your current admin role does not allow this module. No substitute records were loaded."
      : unsupported
        ? "Unsupported capability reported honestly"
        : configuration
          ? "The admin environment is not configured consistently"
          : "No synthetic fallback is shown";
  return <SectionCard title={title} description={payload.message || "This module has no connected backend in the selected environment."}><div className={styles.capabilityNotice}><span className={styles.capabilityIcon} aria-hidden="true">i</span><div><strong>{explanation}</strong><p>{payload.message || "Connect and authorize the required backend before using this module."}</p></div></div><div className={styles.reviewActions}><button type="button" className={styles.buttonSecondary} onClick={onRetry}>Check again</button></div></SectionCard>;
}

function DetailFields({ row, section }: { row: AdminRow; section: AdminModuleId }) {
  const allowed = ALLOWED_DETAIL_FIELDS[section];
  return <dl className={styles.detailList}>{recordFields(row, allowed).map((field) => <div className={styles.detailField} key={field.key}><dt className={styles.detailFieldLabel}>{field.label}</dt><dd className={styles.detailFieldValue}>{field.value}</dd></div>)}</dl>;
}

function AnalyticsView({ payload, filters, onFiltersChange, onApplyFilters }: { payload: AdminModulePayload; filters: AdminModuleFilters; onFiltersChange: (filters: AdminModuleFilters) => void; onApplyFilters: (filters: AdminModuleFilters) => void }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const series = payload.rows;
  const totals = payload.summary ?? [];
  const max = Math.max(1, ...series.map((row) => Number(row.value) || 0));
  const days = [...new Set(series.map((row) => textValue(row, "day")))].sort();
  const exportCsv = async () => {
    setExporting(true); setError(""); setMessage("");
    try {
      const blob = await downloadAdminCsv("analytics", { from: filters.from, to: filters.to });
      saveBlob(blob, "yaarlink-analytics.csv");
      setMessage("Analytics CSV exported from the authorized server response.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The analytics export could not be created."); }
    finally { setExporting(false); }
  };
  // The analytics route currently returns JSON; the export button is enabled
  // only when the server advertises support, avoiding a false success claim.
  const exportSupported = payload.data?.export_supported === true;
  return <><Feedback message={message} error={error} /><DateFilters filters={filters} onChange={onFiltersChange} onApply={() => onApplyFilters(filters)} /><div className={styles.statsGrid}>{totals.map((item) => <StatCard key={item.label} label={item.label} value={item.value ?? "—"} detail={item.detail ?? "Records in selected range"} icon="overview" tone={item.tone ?? "green"} />)}</div><SectionCard title="Daily record activity" description="Each bar is a database aggregate for one metric and day." action={exportSupported ? <button type="button" className={styles.buttonSecondary} disabled={exporting} onClick={() => { void exportCsv(); }}>{exporting ? "Exporting…" : "Export CSV"}</button> : undefined}>{days.length ? <div className={styles.analyticsChart} aria-label="Daily record activity chart">{days.map((day) => <div className={styles.chartDay} key={day}><span className={styles.chartDate}>{day}</span><div className={styles.chartBars}>{[...new Set(series.filter((row) => textValue(row, "day") === day).map((row) => textValue(row, "metric")))].map((metric) => { const value = series.find((row) => textValue(row, "day") === day && textValue(row, "metric") === metric); const height = Math.max(4, Math.round((Number(value?.value) || 0) / max * 100)); return <span key={metric} className={styles.chartBar} style={{ height: `${height}%` }} title={`${metric}: ${value?.value ?? 0}`}><i>{metric}</i></span>; })}</div></div>)}</div> : <EmptyState title="No activity in this date range" description="Choose a wider date range or try again after records are created." />}</SectionCard><p className={styles.queueLimitNote}>Analytics counts records by their actual created_at timestamps. They are not payment, revenue or engagement measurements.</p></>;
}

function AuditView({ payload, filters, onFiltersChange, onApplyFilters, onRetry }: { payload: AdminModulePayload; filters: AdminModuleFilters; onFiltersChange: (filters: AdminModuleFilters) => void; onApplyFilters: (filters: AdminModuleFilters) => void; onRetry: () => void }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const pagination = payload.pagination;
  const exportCsv = async () => {
    setExporting(true); setError(""); setMessage("");
    try {
      const blob = await downloadAdminCsv("audit", { q: filters.query, action: filters.tab === "all" ? "" : filters.tab, from: filters.from, to: filters.to });
      saveBlob(blob, "yaarlink-audit.csv"); setMessage("Authorized audit CSV exported.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The audit export could not be created."); }
    finally { setExporting(false); }
  };
  const columns: Column[] = [
    { key: "occurred_at", label: "When" }, { key: "action", label: "Action" }, { key: "resource_type", label: "Resource" }, { key: "resource_id", label: "Resource ID" }, { key: "outcome", label: "Outcome", render: (row) => <StatusBadge status={textValue(row, "outcome") || "unknown"} /> },
  ];
  return <><Feedback message={message} error={error} /><div className={styles.auditFilters}><SearchInput value={filters.query} onChange={(query) => onFiltersChange({ ...filters, query, page: 1 })} placeholder="Search action or resource…" label="Search audit logs" /><label><span>Action contains</span><input value={filters.tab === "all" ? "" : filters.tab} onChange={(event) => onFiltersChange({ ...filters, tab: event.target.value || "all", page: 1 })} placeholder="e.g. report.resolve" /></label><button type="button" className={styles.buttonPrimary} onClick={() => onApplyFilters(filters)}>Search</button><button type="button" className={styles.buttonSecondary} disabled={exporting} onClick={() => { void exportCsv(); }}>{exporting ? "Exporting…" : "Export CSV"}</button></div><DateFilters filters={filters} onChange={onFiltersChange} onApply={() => onApplyFilters(filters)} /><SectionCard title="Audit events" description={pagination ? `${pagination.total.toLocaleString("en-IN")} matching events · page ${pagination.page} of ${pagination.totalPages}` : "Privacy-safe audit metadata"}><GenericTable rows={payload.rows} columns={columns} />{pagination && pagination.totalPages > 1 && <div className={styles.pagination}><button type="button" className={styles.buttonSecondary} disabled={pagination.page <= 1} onClick={() => onApplyFilters({ ...filters, page: pagination.page - 1 })}>Previous</button><span>Page {pagination.page} / {pagination.totalPages}</span><button type="button" className={styles.buttonSecondary} disabled={pagination.page >= pagination.totalPages} onClick={() => onApplyFilters({ ...filters, page: pagination.page + 1 })}>Next</button></div>}</SectionCard><p className={styles.queueLimitNote}><button type="button" className={styles.filterReset} onClick={onRetry}>Reload audit window</button> Audit exports exclude old/new values, credentials, tokens and free-text diffs.</p></>;
}

function SettingsView({ payload, onMutation, busy }: { payload: AdminModulePayload; onMutation: ModuleViewProps["onMutation"]; busy: boolean }) {
  const data = objectData(payload, "policy");
  const [defaultDays, setDefaultDays] = useState(String(data.defaultExpiryDays ?? data.default_expiry_days ?? 45));
  const [maxDays, setMaxDays] = useState(String(data.maxExpiryDays ?? data.max_expiry_days ?? 180));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const save = async () => {
    setMessage(""); setError("");
    const policy = { defaultExpiryDays: Number(defaultDays), maxExpiryDays: Number(maxDays) };
    if (!Number.isInteger(policy.defaultExpiryDays) || !Number.isInteger(policy.maxExpiryDays) || policy.defaultExpiryDays < 7 || policy.defaultExpiryDays > 90 || policy.maxExpiryDays < policy.defaultExpiryDays || policy.maxExpiryDays > 365) { setError("Default expiry must be 7–90 days; maximum expiry must be at least the default and no more than 365 days."); return; }
    try { const result = await onMutation("settings", { action: "save", policy }) as { message?: string }; setMessage(result.message ?? "Settings saved and audited."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Settings could not be saved."); }
  };
  return <><Feedback message={message} error={error} /><SectionCard title="Campaign expiry policy" description="These values are read by campaign creation and deadline validation on the server."><div className={styles.settingsForm}><label><span>Default expiry (days)</span><input type="number" min={7} max={90} value={defaultDays} onChange={(event) => setDefaultDays(event.target.value)} /></label><label><span>Maximum expiry (days)</span><input type="number" min={7} max={365} value={maxDays} onChange={(event) => setMaxDays(event.target.value)} /></label><button type="button" className={styles.buttonPrimary} disabled={busy} onClick={() => { void save(); }}>{busy ? "Saving…" : "Save settings"}</button></div><p className={styles.queueLimitNote}>Saving writes the two non-secret settings rows and records a privacy-safe audit event. Credentials and signing secrets are never editable here.</p></SectionCard></>;
}

function HealthView({ payload, onRetry }: { payload: AdminModulePayload; onRetry: () => void }) {
  const data = payload.data ?? {};
  const database = objectData(payload, "database");
  const auth = objectData(payload, "auth");
  const rest = objectData(payload, "rest");
  const pool = nestedObject(database.pool);
  const checks = nestedObject(database.checks);
  const databaseScope = textValue(database, "scope");
  const databaseLabel = databaseScope === "preview" ? "PostgreSQL + Preview admin schema" : "PostgreSQL + app schema";
  const probes = [{ label: databaseLabel, value: database, icon: "database" as const }, { label: "Supabase Auth", value: auth, icon: "shield" as const }, { label: "Supabase REST / admin RPC", value: rest, icon: "info" as const }];
  const restState = textValue(rest, "state");
  const restDetail = restState === "ok" ? "admin.has_permission returned true" : `${restState || "unknown"} · schema ${textValue(rest, "schema") || "unknown"} · RPC ${textValue(rest, "rpc") || "unknown"} · authorization ${textValue(rest, "authorization") || "unknown"}`;
  return <><div className={styles.healthBanner}><span className={data.ok ? styles.healthOk : styles.healthBad}><span />{data.ok ? "All probes healthy" : "Degraded service detected"}</span><button type="button" className={styles.buttonSecondary} onClick={onRetry}>Run probes again</button></div><div className={styles.statsGrid}>{probes.map((probe) => <StatCard key={probe.label} label={probe.label} value={probe.value.ok ? "OK" : "Check failed"} detail={probe.label === "Supabase REST / admin RPC" && restState ? restDetail : probe.value.error ? String(probe.value.error) : `Checked ${textValue(probe.value, "checkedAt") || "just now"}`} icon={probe.icon} tone={probe.value.ok ? "green" : "terracotta"} />)}</div><SectionCard title="Database detail" description="Schema and pool counters are returned only to the authorized admin session."><dl className={styles.detailList}><div className={styles.detailField}><dt>Health scope</dt><dd>{databaseScope === "preview" ? "Preview admin, audit and security schema" : "Application schema"}</dd></div><div className={styles.detailField}><dt>Database</dt><dd>{textValue(checks, "database") || "unknown"}</dd></div><div className={styles.detailField}><dt>Schema</dt><dd>{textValue(checks, "schema") || "unknown"}</dd></div><div className={styles.detailField}><dt>Missing schema items</dt><dd>{database.missingSchemaItems === null ? "Unknown" : String(database.missingSchemaItems ?? "Not provided")}</dd></div><div className={styles.detailField}><dt>Pool connections</dt><dd>{textValue(pool, "totalCount") || "0"} total · {textValue(pool, "idleCount") || "0"} idle · {textValue(pool, "waitingCount") || "0"} waiting</dd></div><div className={styles.detailField}><dt>Pool errors</dt><dd>{textValue(pool, "errorCount") || "0"}</dd></div></dl></SectionCard>{restState && <SectionCard title="Admin RPC probe detail" description="The health check calls the same schema-qualified permission RPC used by protected admin requests."><dl className={styles.detailList}><div className={styles.detailField}><dt>State</dt><dd>{restState}</dd></div><div className={styles.detailField}><dt>Schema exposure</dt><dd>{textValue(rest, "schema") || "unknown"}</dd></div><div className={styles.detailField}><dt>RPC availability</dt><dd>{textValue(rest, "rpc") || "unknown"}</dd></div><div className={styles.detailField}><dt>Authorization</dt><dd>{textValue(rest, "authorization") || "unknown"}</dd></div></dl></SectionCard>}</>;
}

function SecurityView({ payload }: { payload: AdminModulePayload }) {
  const mfa = objectData(payload, "mfa"); const profile = objectData(payload, "profile");
  const authentication = objectData(payload, "authentication");
  const sessions = arrayData(payload, "sessions"); const events = arrayData(payload, "events"); const alerts = arrayData(payload, "alerts");
  const mfaAvailable = Object.keys(mfa).length > 0;
  const authenticationAvailable = Object.keys(authentication).length > 0;
  const verifiedTotp = mfa.has_verified_totp === true;
  const sessionColumns: Column[] = [{ key: "session_id", label: "Session" }, { key: "auth_user_id", label: "Admin ID" }, { key: "aal_at_issue", label: "AAL" }, { key: "created_at", label: "Created" }, { key: "last_seen_at", label: "Last seen" }, { key: "revoked_at", label: "Revoked" }];
  const eventColumns: Column[] = [{ key: "occurred_at", label: "When" }, { key: "event_type", label: "Event" }, { key: "severity", label: "Severity", render: (row) => <StatusBadge status={textValue(row, "severity") || "unknown"} /> }, { key: "auth_user_id", label: "Admin ID" }];
  return <><div className={styles.statsGrid}>
    <StatCard label="MFA assurance" value={mfaAvailable ? verifiedTotp ? "Verified TOTP" : "Not verified" : "Unavailable"} detail={mfaAvailable ? `${textValue(mfa, "totp_verified_factor_count") || "0"} verified of ${textValue(mfa, "totp_factor_count") || "0"} TOTP factor(s)` : "Live Auth factor metadata is unavailable"} icon="shield" tone={mfaAvailable && verifiedTotp ? "green" : "sun"} />
    <StatCard label="Authentication" value={authenticationAvailable ? textValue(authentication, "aal") || "Verified" : "Unavailable"} detail={authenticationAvailable ? `${textValue(authentication, "session_registered") === "true" ? "Current session registered" : "Current session not registered"} · ${textValue(authentication, "active_admin") === "true" ? "active admin" : "admin status unavailable"}` : "Authentication metadata was not returned"} icon="lock" tone={authenticationAvailable && textValue(authentication, "aal") === "aal2" ? "green" : "sun"} />
    <StatCard label="Admin status" value={textValue(profile, "status") || "Unknown"} detail={textValue(profile, "display_name") || "Current administrator"} icon="user" />
    <StatCard label="Registered sessions" value={sessions.length} detail="Current registry window · read only" icon="lock" />
    <StatCard label="Security alerts" value={alerts.length} detail="Returned alert records" icon="alert" tone="terracotta" />
  </div><SectionCard title="Registered sessions" description="Read-only session metadata. This module cannot revoke sessions or change MFA enrollment."><GenericTable rows={sessions} columns={sessionColumns} emptyTitle="No registered sessions returned" emptyDescription="The authorized session registry returned zero rows. No session was created or revoked by this module." /></SectionCard><div className={styles.reviewGrid}><SectionCard title="Security events" description="Recent event metadata; detail payloads and secret material are not exposed."><GenericTable rows={events} columns={eventColumns} emptyTitle="No security events returned" emptyDescription="The authorized security event query returned zero rows. No event was created by this module." /></SectionCard><SectionCard title="Security alerts" description="Actual alert records, if present."><GenericTable rows={alerts} columns={[{ key: "created_at", label: "Created" }, { key: "title", label: "Alert" }, { key: "severity", label: "Severity" }, { key: "status", label: "Status" }]} emptyTitle="No security alerts returned" emptyDescription="The authorized alert query returned zero rows. No alert was created or resolved by this module." /></SectionCard></div></>;
}

function AdminsView({ payload, onMutation, busy, onRetry }: { payload: AdminModulePayload; onMutation: ModuleViewProps["onMutation"]; busy: boolean; onRetry: () => void }) {
  const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const profiles = arrayData(payload, "profiles"); const roles = arrayData(payload, "roles"); const assignments = arrayData(payload, "assignments"); const invitations = arrayData(payload, "invitations");
  const [selectedRole, setSelectedRole] = useState(""); const [reason, setReason] = useState("");
  const [selectedProfile, setSelectedProfile] = useState<AdminRow | null>(null);
  const [pendingRoleAction, setPendingRoleAction] = useState<"grant" | "revoke" | null>(null);
  const profilesSupported = payload.data?.profiles_supported as boolean | undefined;
  const rolesSupported = payload.data?.roles_supported as boolean | undefined;
  const assignmentsSupported = payload.data?.assignments_supported as boolean | undefined;
  const invitationsSupported = payload.data?.invitations_supported as boolean | undefined;
  const roleWritesMetadata = payload.data?.role_writes_supported as boolean | undefined;
  const roleWritesSupported = roleWritesMetadata === true;
  const changeRole = async (profile: AdminRow, roleAction: "grant" | "revoke") => {
    if (!roleWritesSupported) { setError("Role writes are not available in this environment."); return; }
    if (!selectedRole) { setError("Choose a role first."); return; }
    setMessage(""); setError("");
    try { const result = await onMutation("admins", { action: "set_role", userId: textValue(profile, "auth_user_id"), role: selectedRole, roleAction, reason }) as { message?: string }; setMessage(result.message ?? "Role assignment changed and audited."); setReason(""); setPendingRoleAction(null); onRetry(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Role could not be changed."); setPendingRoleAction(null); }
  };
  return <><Feedback message={message} error={error} /><SectionCard title="Administrator profiles" description={`${profiles.length} returned profiles · role assignments are read live by the database`}>{profilesSupported === false ? <EmptyState title="Administrator profiles are not authorized" description="Your current role cannot read the administrator profile directory. No profile records were substituted." /> : profiles.length ? <GenericTable rows={profiles} columns={[{ key: "display_name", label: "Administrator" }, { key: "status", label: "Status", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> }, { key: "is_owner", label: "Owner", render: (row) => textValue(row, "is_owner") === "true" ? "Yes" : "No" }, { key: "last_login_at", label: "Last login" }]} onView={setSelectedProfile} viewLabel="Select admin" /> : <EmptyState title={profilesSupported === undefined ? "Profile availability was not reported" : "No administrator profiles returned"} description={profilesSupported === undefined ? "The directory response did not include profile capability metadata. Refresh after the Preview RPC is updated." : "The authorized admin directory returned zero profiles. No profile has been created by this dashboard."} />}</SectionCard><div className={styles.reviewGrid}><SectionCard title="Roles" description={`${roles.length} roles returned`}>{rolesSupported === false ? <EmptyState title="Role definitions are not authorized" description="Your current role cannot read role definitions. The empty array is not being presented as a zero-role directory." /> : roles.length ? <GenericTable rows={roles} columns={[{ key: "key", label: "Key" }, { key: "name", label: "Name" }, { key: "description", label: "Description" }]} /> : <EmptyState title={rolesSupported === undefined ? "Role availability was not reported" : "No roles returned"} description={rolesSupported === undefined ? "The directory response did not include role capability metadata. Refresh after the Preview RPC is updated." : "The authorized role directory returned zero roles. No role has been created by this dashboard."} />}</SectionCard><SectionCard title="Invitations" description={invitationsSupported === true ? "Invitation metadata visible to authorized admins" : "Invitation metadata is not available to this role"}>{invitationsSupported !== true ? <EmptyState title={invitationsSupported === false ? "Invitation metadata is not authorized" : "Invitation availability was not reported"} description={invitationsSupported === false ? "Your current role cannot read invitation metadata. No invitation records were substituted." : "The directory response did not include invitation capability metadata."} /> : invitations.length ? <GenericTable rows={invitations} columns={[{ key: "email", label: "Email" }, { key: "status", label: "Status" }, { key: "intended_role_key", label: "Intended role" }, { key: "expires_at", label: "Expires" }]} /> : <EmptyState title="No invitations returned" description="The authorized invitation directory returned zero rows. No invitation has been created by this dashboard." />}</SectionCard></div><SectionCard title="Role assignment" description="Role changes require roles.manage and are performed by the mediated Preview RPC.">{roleWritesSupported ? <div className={styles.roleForm}><label><span>Role</span><select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)}><option value="">Choose a role…</option>{roles.map((role) => <option key={textValue(role, "key")} value={textValue(role, "key")}>{textValue(role, "name") || textValue(role, "key")}</option>)}</select></label><label><span>Reason (optional)</span><input value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder="Operational reason…" /></label><p className={styles.queueLimitNote}>Select an administrator in the directory above, then choose a role and action. Production role writes remain unavailable until a reviewed RPC exists.</p><div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} disabled={busy || !selectedRole || !selectedProfile || !roleWritesSupported} onClick={() => setPendingRoleAction("grant")}>Grant selected admin</button><button type="button" className={styles.buttonDanger} disabled={busy || !selectedRole || !selectedProfile || !roleWritesSupported} onClick={() => setPendingRoleAction("revoke")}>Revoke selected admin</button></div></div> : <EmptyState title={roleWritesMetadata === undefined ? "Role write availability was not reported" : "Role writes are not authorized"} description={roleWritesMetadata === undefined ? "The directory response did not include role-write capability metadata. No role mutation control is enabled." : "Your current role cannot grant or revoke role assignments. No role mutation control is enabled."} />}</SectionCard><SectionCard title="Assignment history" description={`${assignments.length} returned assignment rows`}>{assignmentsSupported === false ? <EmptyState title="Role assignments are not authorized" description="Your current role cannot read role assignment history. No assignment records were substituted." /> : assignments.length ? <GenericTable rows={assignments} columns={[{ key: "auth_user_id", label: "Admin ID" }, { key: "role_key", label: "Role" }, { key: "granted_at", label: "Granted" }, { key: "is_current", label: "Current", render: (row) => textValue(row, "is_current") === "true" ? "Yes" : "No" }]} /> : <EmptyState title={assignmentsSupported === undefined ? "Assignment availability was not reported" : "No role assignments returned"} description={assignmentsSupported === undefined ? "The directory response did not include assignment capability metadata. Refresh after the Preview RPC is updated." : "The authorized assignment directory returned zero rows. No assignment has been created by this dashboard."} />}</SectionCard><ConfirmationDialog open={pendingRoleAction !== null} title={pendingRoleAction === "revoke" ? "Revoke selected role?" : "Grant selected role?"} description={selectedProfile ? `${pendingRoleAction === "revoke" ? "Revoke" : "Grant"} ${selectedRole} for ${textValue(selectedProfile, "display_name") || textValue(selectedProfile, "auth_user_id")}? The operation requires server-side authorization and creates an audit event.` : ""} confirmLabel={pendingRoleAction === "revoke" ? "Confirm revocation" : "Confirm grant"} danger={pendingRoleAction === "revoke"} busy={busy} onConfirm={() => { if (selectedProfile && pendingRoleAction) void changeRole(selectedProfile, pendingRoleAction); }} onClose={() => { if (!busy) setPendingRoleAction(null); }} /></>;
}

function ReportsView({ payload, onMutation, busy, onRetry }: { payload: AdminModulePayload; onMutation: ModuleViewProps["onMutation"]; busy: boolean; onRetry: () => void }) {
  const [selected, setSelected] = useState<AdminRow | null>(null); const [note, setNote] = useState(""); const [decision, setDecision] = useState<"resolve" | "dismiss" | null>(null); const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const history = arrayData(payload, "history").filter((event) => selected !== null && textValue(event, "entity_id") === textValue(selected, "id"));
  const submit = async () => {
    if (!selected || !decision) return;
    if (!note.trim()) { setError("A moderation note is required."); return; }
    setMessage(""); setError("");
    try { const result = await onMutation("reports", { action: "decide", id: textValue(selected, "id"), decision, note: note.trim() }) as { message?: string }; setMessage(result.message ?? "Moderation decision saved and audited."); setSelected(null); setNote(""); setDecision(null); onRetry(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The decision could not be saved."); }
  };
  const columns: Column[] = [{ key: "target_title", label: "Reported record" }, { key: "reason", label: "Reason" }, { key: "status", label: "Status", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> }, { key: "created_at", label: "Reported" }];
  return <><Feedback message={message} error={error} /><SectionCard title="Reports" description="Reporter details are visible only to authorized moderation roles. Evidence attachments are not stored in the current schema."><GenericTable rows={payload.rows} columns={columns} onView={(row) => { setSelected(row); setNote(""); setDecision(null); setError(""); }} viewLabel="Review" /></SectionCard><DetailDrawer open={selected !== null} title={selected ? `Report · ${textValue(selected, "target_title") || textValue(selected, "id")}` : "Report"} eyebrow="Moderation decision" onClose={() => { if (!busy) { setSelected(null); setDecision(null); } }} footer={selected && <><button type="button" className={styles.buttonSecondary} onClick={() => setSelected(null)}>Close</button><button type="button" className={styles.buttonSecondary} disabled={busy || textValue(selected, "status") !== "open"} onClick={() => setDecision("dismiss")}>Dismiss</button><button type="button" className={styles.buttonPrimary} disabled={busy || textValue(selected, "status") !== "open"} onClick={() => setDecision("resolve")}>Resolve</button></>}>{selected && <><DetailFields row={selected} section="reports" /><div className={styles.reviewNote}><span>No evidence attachment table exists in the current schema. Reporter details above are the available evidence fields.</span></div><label className={styles.reviewReason}><span className={styles.reviewReasonLabel}>Moderation note <span className={styles.reviewReasonHint}>(required for the decision)</span></span><textarea value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} placeholder="Record the decision rationale…" /></label>{history.length > 0 && <SectionCard title="Decision history" description="Privacy-safe audit events for this report"><GenericTable rows={history} columns={[{ key: "created_at", label: "When" }, { key: "action", label: "Action" }, { key: "from_status", label: "From" }, { key: "to_status", label: "To" }]} /></SectionCard>}</>}</DetailDrawer><ConfirmationDialog open={decision !== null} title={decision === "resolve" ? "Resolve report?" : "Dismiss report?"} description={selected ? `Save a ${decision} decision for ${textValue(selected, "target_title") || textValue(selected, "id")}? The note and audit event will be stored on the server.` : ""} confirmLabel={decision === "resolve" ? "Confirm resolution" : "Confirm dismissal"} danger={decision === "dismiss"} busy={busy} onConfirm={() => { void submit(); }} onClose={() => { if (!busy) setDecision(null); }} /></>;
}

function UsersView({ payload, onMutation, busy, onRetry }: { payload: AdminModulePayload; onMutation: ModuleViewProps["onMutation"]; busy: boolean; onRetry: () => void }) {
  const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const [selected, setSelected] = useState<AdminRow | null>(null);
  const revoke = async () => {
    if (!selected) return;
    setMessage(""); setError("");
    try { const result = await onMutation("users", { action: "revoke_sessions", id: textValue(selected, "id") }) as { message?: string }; setMessage(result.message ?? "Session operation completed."); setSelected(null); onRetry(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Sessions could not be revoked."); setSelected(null); }
  };
  return <><Feedback message={message} error={error} /><SectionCard title="User accounts" description="Account suspension is not supported by the current schema. Active app sessions can be revoked with users.manage."><GenericTable rows={payload.rows} columns={[{ key: "name", label: "User" }, { key: "email", label: "Email" }, { key: "role", label: "Role" }, { key: "email_verified_at", label: "Email verified" }, { key: "active_sessions", label: "Active sessions" }]} onView={setSelected} viewLabel="Revoke sessions" /></SectionCard><ConfirmationDialog open={selected !== null} title="Revoke account sessions?" description={selected ? `Revoke every active app session for ${textValue(selected, "name") || textValue(selected, "email") || textValue(selected, "id")}? This does not suspend the account and is audited.` : ""} confirmLabel="Revoke sessions" danger busy={busy} onConfirm={() => { void revoke(); }} onClose={() => { if (!busy) setSelected(null); }} /></>;
}

function OverviewView({ payload, onNavigateModule }: { payload: AdminModulePayload; onNavigateModule: (section: AdminModuleId) => void }) {
  const marketplace = objectData(payload, "marketplace"); const app = objectData(payload, "app"); const analytics = nestedObject(app.analytics);
  const creatorRows = Array.isArray(marketplace.creators) ? marketplace.creators as AdminRow[] : []; const campaignRows = Array.isArray(marketplace.campaigns) ? marketplace.campaigns as AdminRow[] : [];
  const activity = payload.rows;
  const pending = creatorRows.filter((row) => textValue(row, "status") === "pending").length + campaignRows.filter((row) => textValue(row, "status") === "pending").length;
  const totals = nestedObject(analytics.totals);
  return <><section className={styles.overviewHero}><div className={styles.heroCopy}><p className={styles.heroEyebrow}>YaarLink / operations workspace</p><h1 className={styles.heroTitle}>Thoughtful review.<br /><span className={styles.heroStatement}>Real connections.</span></h1><p className={styles.heroDescription}>Every number and activity row comes from an authorized backend response. Unconnected capabilities stay explicitly marked instead of being filled with demo data.</p><div className={styles.heroActions}><button type="button" className={styles.buttonSun} onClick={() => onNavigateModule("creators")}>Open creator review<span aria-hidden="true">→</span></button><button type="button" className={styles.buttonGhost} onClick={() => onNavigateModule("reports")}>Open moderation<span aria-hidden="true">→</span></button></div><div className={styles.heroMeta}><span>AAL2 verified session</span><span>{textValue(objectData(payload, "range"), "from") || "Date range"} · real backend signals</span></div></div><div className={styles.heroPanel}><div className={styles.heroPanelHeader}><span>Available operational signals</span><span aria-hidden="true">◆</span></div><div className={styles.heroPanelGrid}>{(payload.summary ?? []).map((item) => <div className={styles.heroPanelCard} key={item.label}><strong className={styles.heroPanelValue}>{item.value ?? "—"}</strong><span className={styles.heroPanelLabel}>{item.label}</span></div>)}</div><div className={styles.heroPanelFooter}>Queue and analytics availability are reported separately.</div></div></section><div className={styles.statsGrid}><StatCard label="Pending review" value={marketplace.status === "ready" ? pending : "—"} detail={marketplace.status === "ready" ? "Returned creator and campaign queues" : "Review queue is unavailable"} icon="clock" tone="sun" /><StatCard label="Creators in range" value={textValue(totals, "creators") || "—"} detail="Actual creator records" icon="creators" /><StatCard label="Campaigns in range" value={textValue(totals, "campaigns") || "—"} detail="Actual campaign records" icon="campaigns" tone="terracotta" /><StatCard label="Applications in range" value={textValue(totals, "applications") || "—"} detail="Actual application records" icon="briefcase" /></div><div className={styles.reviewGrid}><SectionCard title="Recent audit activity" description="Latest privacy-safe activity in the selected app-schema window"><GenericTable rows={activity} columns={[{ key: "occurred_at", label: "When" }, { key: "action", label: "Action" }, { key: "resource_type", label: "Resource" }, { key: "outcome", label: "Outcome" }]} /></SectionCard><SectionCard title="Module availability" description="No unrelated queue is used as a substitute"><div className={styles.capabilityList}><button type="button" onClick={() => onNavigateModule("analytics")}><span>Analytics</span><StatusBadge status={app.status === "ready" ? "connected" : "unavailable"} /></button><button type="button" onClick={() => onNavigateModule("audit")}><span>Audit logs</span><StatusBadge status={app.status === "ready" ? "connected" : "unavailable"} /></button><button type="button" onClick={() => onNavigateModule("health")}><span>System health</span><StatusBadge status="pending" /></button></div></SectionCard></div></>;
}

export function AdminModuleView(props: ModuleViewProps) {
  const { section, payload, loading, error, errorCode, filters, onFiltersChange, onApplyFilters, onRetry, onMutation, busy, onReview, onNavigateModule } = props;
  const [selected, setSelected] = useState<AdminRow | null>(null);
  if (loading && (!payload || (payload.status === "empty" && payload.rows.length === 0))) return <><PageHeading eyebrow={ADMIN_MODULE_BY_ID[section].group} title={TITLES[section]} description={DESCRIPTIONS[section]} /><LoadingSkeleton rows={5} /></>;
  const capabilityError: AdminModulePayload | undefined = error && !payload && errorCode && ADMIN_CAPABILITY_ERROR_CODES.has(errorCode)
    ? { module: section, status: "unavailable", capability: "unavailable", code: errorCode, message: error, rows: [] }
    : undefined;
  if (capabilityError) return <><PageHeading eyebrow={ADMIN_MODULE_BY_ID[section].group} title={TITLES[section]} description={DESCRIPTIONS[section]} /><CapabilityState payload={capabilityError} onRetry={onRetry} /></>;
  if (error && !payload) return <><PageHeading eyebrow={ADMIN_MODULE_BY_ID[section].group} title={TITLES[section]} description={DESCRIPTIONS[section]} /><SectionCard title="Module could not be loaded" description={error}><button type="button" className={styles.buttonPrimary} onClick={onRetry}>Try again</button></SectionCard></>;
  if (!payload || payload.status === "unavailable") return <><PageHeading eyebrow={ADMIN_MODULE_BY_ID[section].group} title={TITLES[section]} description={DESCRIPTIONS[section]} />{payload ? <CapabilityState payload={payload} onRetry={onRetry} /> : <SectionCard title="Module is unavailable" description="No backend response was returned."><button type="button" className={styles.buttonSecondary} onClick={onRetry}>Try again</button></SectionCard>}</>;

  const rows = payload.rows;
  const statuses = payload.filters?.statuses ?? uniqueStatuses(rows);
  const filtered = filterRecords(rows, filters.tab, filters.query);
  const updateFilters = (next: AdminModuleFilters) => onFiltersChange(next);
  const headingActions = <button type="button" className={styles.buttonSecondary} onClick={onRetry} disabled={loading}><span aria-hidden="true">↻</span>{loading ? "Refreshing…" : "Refresh"}</button>;
  let content: ReactNode;
  if (section === "overview") content = <OverviewView payload={payload} onNavigateModule={onNavigateModule} />;
  else if (section === "creators" || section === "campaigns") content = <SectionCard title={`${section === "creators" ? "Creator" : "Campaign"} records`} description={`${filtered.length} of ${rows.length} returned records · queue limit 200`}><FilterToolbar rows={rows} filters={filters} onChange={updateFilters} statuses={statuses} searchLabel={section} /><QueueTable rows={filtered} kind={section === "creators" ? "creator" : "campaign"} onView={(row) => onReview(row, section === "creators" ? "creator" : "campaign")} /></SectionCard>;
  else if (section === "analytics") content = <AnalyticsView payload={payload} filters={filters} onFiltersChange={updateFilters} onApplyFilters={onApplyFilters} />;
  else if (section === "audit") content = <AuditView payload={payload} filters={filters} onFiltersChange={updateFilters} onApplyFilters={onApplyFilters} onRetry={onRetry} />;
  else if (section === "settings") content = <SettingsView key={JSON.stringify(payload.data ?? {})} payload={payload} onMutation={onMutation} busy={busy} />;
  else if (section === "health") content = <HealthView payload={payload} onRetry={onRetry} />;
  else if (section === "security") content = <SecurityView payload={payload} />;
  else if (section === "admins") content = <AdminsView payload={payload} onMutation={onMutation} busy={busy} onRetry={onRetry} />;
  else if (section === "reports") content = <ReportsView payload={payload} onMutation={onMutation} busy={busy} onRetry={onRetry} />;
  else if (section === "users") content = <UsersView payload={payload} onMutation={onMutation} busy={busy} onRetry={onRetry} />;
  else if (section === "agencies") content = <AgencyManagementView payload={payload} filters={filters} loading={loading} busy={busy} onFiltersChange={updateFilters} onApplyFilters={onApplyFilters} onMutation={onMutation} onRetry={onRetry} />;
  else {
    const columns: Column[] = section === "collaborations" ? [{ key: "campaign_title", label: "Campaign" }, { key: "creator_name", label: "Creator" }, { key: "status", label: "Status", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> }, { key: "quote_amount", label: "Proposed quote" }, { key: "proposed_timeline", label: "Proposed timeline" }] : section === "brands" ? [{ key: "name", label: "Brand" }, { key: "owner_email", label: "Owner" }, { key: "status", label: "Status", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> }, { key: "created_at", label: "Created" }] : section === "notifications" ? [{ key: "campaign_title", label: "Campaign" }, { key: "kind", label: "Kind" }, { key: "application_status", label: "Application status" }, { key: "created_at", label: "Created" }, { key: "read_at", label: "Read" }] : [{ key: "name", label: "Name" }, { key: "status", label: "Status" }, { key: "created_at", label: "Created" }];
    content = <><Feedback error={error} /><SectionCard title={`${TITLES[section]} records`} description={`${filtered.length} of ${rows.length} returned records`}><FilterToolbar rows={rows} filters={filters} onChange={updateFilters} statuses={statuses} searchLabel={section} />{section === "notifications" && <p className={styles.queueLimitNote}>Delivery retry is unavailable: no delivery worker or delivery log is connected. History is still real and read-only.</p>}{section === "collaborations" && <p className={styles.queueLimitNote}>Quotes and timelines are application proposals, not confirmed deals. Deliverables, deadlines outside the proposal, notes beyond the stored decision note, and payments are not invented.</p>}<GenericTable rows={filtered} columns={columns} onView={(row) => setSelected(row)} viewLabel="View" /></SectionCard><DetailDrawer open={selected !== null} title={selected ? textValue(selected, "name") || textValue(selected, "campaign_title") || textValue(selected, "id") : "Record details"} eyebrow={TITLES[section]} onClose={() => setSelected(null)} footer={<button type="button" className={styles.buttonSecondary} onClick={() => setSelected(null)}>Close</button>}>{selected && <DetailFields row={selected} section={section} />}</DetailDrawer></>;
  }
  return <><PageHeading eyebrow={ADMIN_MODULE_BY_ID[section].group} title={TITLES[section]} description={DESCRIPTIONS[section]} actions={headingActions} />{error && <Feedback error={error} />}{section === "overview" && <DateFilters filters={filters} onChange={updateFilters} onApply={() => onApplyFilters(filters)} />}{content}</>;
}
