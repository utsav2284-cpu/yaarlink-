"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import type { AdminModuleId } from "@/shared/admin-modules";
import { adminSupabase } from "@/lib/admin-supabase";
import { adminApi } from "./admin-api";
import {
  ConfirmationDialog,
  DetailDrawer,
  EmptyState,
  Feedback,
  LoadingSkeleton,
  SearchInput,
  SectionCard,
  StatCard,
  StatusBadge,
  Tabs,
} from "./admin-ui";
import { recordFields, textValue, type AdminModuleFilters, type AdminModulePayload, type AdminRow } from "./admin-review";
import styles from "./admin.module.css";

type Mutation = (module: AdminModuleId, body: Record<string, unknown>) => Promise<unknown>;
type Props = {
  payload: AdminModulePayload;
  filters: AdminModuleFilters;
  loading: boolean;
  busy: boolean;
  onFiltersChange: (filters: AdminModuleFilters) => void;
  onApplyFilters: (filters: AdminModuleFilters) => void;
  onMutation: Mutation;
  onRetry: () => void;
};

type Column = { key: string; label: string; render?: (row: AdminRow) => ReactNode };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function rows(value: unknown): AdminRow[] {
  return Array.isArray(value) ? value as AdminRow[] : [];
}

function booleanValue(value: unknown): boolean {
  return value === true;
}

function DataTable({ items, columns, onView, viewLabel = "View" }: { items: AdminRow[]; columns: Column[]; onView?: (row: AdminRow) => void; viewLabel?: string }) {
  if (!items.length) return <EmptyState title="No records returned" description="The authorized query returned zero rows. No substitute records were created." />;
  return <>
    <div className={styles.tableScroll}><table className={styles.dataTable}><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}{onView && <th><span className={styles.srOnly}>Actions</span></th>}</tr></thead><tbody>{items.map((row, index) => <tr key={textValue(row, "id") || (textValue(row, "member_id") ? `${textValue(row, "relationship_id")}:${textValue(row, "member_id")}` : textValue(row, "relationship_id")) || `${index}`}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : textValue(row, column.key) || "Not provided"}</td>)}{onView && <td className={styles.rowAction}><button type="button" onClick={() => onView(row)}>{viewLabel}<span aria-hidden="true">›</span></button></td>}</tr>)}</tbody></table></div>
    <div className={styles.mobileQueueList}>{items.map((row, index) => <article className={styles.mobileQueueCard} key={textValue(row, "id") || `${index}`}><div className={styles.mobileQueueTop}><div><h3>{textValue(row, "agency_name") || textValue(row, "name") || textValue(row, "member_name") || textValue(row, "email") || textValue(row, "action") || `Record ${index + 1}`}</h3><p>{textValue(row, "email") || textValue(row, "slug") || textValue(row, "status") || "Agency record"}</p></div>{textValue(row, "account_status") && <StatusBadge status={textValue(row, "account_status")} />}</div><dl className={styles.mobileDetailList}>{columns.slice(0, 3).map((column) => <div key={column.key}><dt>{column.label}</dt><dd>{column.render ? column.render(row) : textValue(row, column.key) || "Not provided"}</dd></div>)}</dl>{onView && <button type="button" onClick={() => onView(row)}>{viewLabel}<span aria-hidden="true">→</span></button>}</article>)}</div>
  </>;
}

function PermissionEmpty({ label }: { label: string }) {
  return <EmptyState title={`${label} is not authorized`} description="Your current agency or platform role cannot read this section. The empty array is not being presented as an authorized empty directory." />;
}

function CreateAgencyForm({ value, onChange, onSubmit, busy }: { value: Record<string, string>; onChange: (value: Record<string, string>) => void; onSubmit: () => void; busy: boolean }) {
  const update = (key: string, next: string) => onChange({ ...value, [key]: next });
  return <div className={styles.agencyFormGrid}>
    <label><span>Agency name *</span><input required maxLength={160} value={value.agencyName} onChange={(event) => update("agencyName", event.target.value)} /></label>
    <label><span>Legal name</span><input maxLength={180} value={value.legalName} onChange={(event) => update("legalName", event.target.value)} /></label>
    <label><span>Slug</span><input maxLength={180} value={value.slug} onChange={(event) => update("slug", event.target.value)} placeholder="Generated from the name when blank" /></label>
    <label><span>Business email</span><input type="email" maxLength={320} value={value.businessEmail} onChange={(event) => update("businessEmail", event.target.value)} /></label>
    <label><span>Owner Auth user UUID *</span><input required value={value.ownerUserId} onChange={(event) => update("ownerUserId", event.target.value)} placeholder="Existing confirmed Auth user" /><small>The owner is a real Auth user. Agency ownership never grants Super Admin or another platform role.</small></label>
    <label><span>Country</span><input maxLength={100} value={value.country} onChange={(event) => update("country", event.target.value)} /></label>
    <label><span>State</span><input maxLength={100} value={value.state} onChange={(event) => update("state", event.target.value)} /></label>
    <label><span>City</span><input maxLength={100} value={value.city} onChange={(event) => update("city", event.target.value)} /></label>
    <label className={styles.agencyFormWide}><span>Description</span><textarea maxLength={4000} value={value.description} onChange={(event) => update("description", event.target.value)} /></label>
    <div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} disabled={busy || !value.agencyName.trim() || !value.ownerUserId.trim()} onClick={onSubmit}>{busy ? "Creating…" : "Create agency"}</button></div>
  </div>;
}

function ProfileForm({ agency, onSave, busy }: { agency: AdminRow; onSave: (payload: Record<string, unknown>) => void; busy: boolean }) {
  const [value, setValue] = useState<Record<string, string>>(() => Object.fromEntries(["agency_name", "legal_name", "slug", "business_email", "country", "state", "city", "description", "website"].map((key) => [key, textValue(agency, key)])));
  const update = (key: string, next: string) => setValue((current) => ({ ...current, [key]: next }));
  const payload = {
    agencyName: value.agency_name, legalName: value.legal_name || null, slug: value.slug,
    businessEmail: value.business_email || null, country: value.country || null, state: value.state || null,
    city: value.city || null, description: value.description || null, website: value.website || null,
  };
  return <div className={styles.agencyFormGrid}>
    <label><span>Agency name</span><input value={value.agency_name} onChange={(event) => update("agency_name", event.target.value)} /></label>
    <label><span>Legal name</span><input value={value.legal_name} onChange={(event) => update("legal_name", event.target.value)} /></label>
    <label><span>Slug</span><input value={value.slug} onChange={(event) => update("slug", event.target.value)} /></label>
    <label><span>Business email</span><input type="email" value={value.business_email} onChange={(event) => update("business_email", event.target.value)} /></label>
    <label><span>Country</span><input value={value.country} onChange={(event) => update("country", event.target.value)} /></label>
    <label><span>State</span><input value={value.state} onChange={(event) => update("state", event.target.value)} /></label>
    <label><span>City</span><input value={value.city} onChange={(event) => update("city", event.target.value)} /></label>
    <label><span>Website</span><input value={value.website} onChange={(event) => update("website", event.target.value)} /></label>
    <label className={styles.agencyFormWide}><span>Description</span><textarea value={value.description} onChange={(event) => update("description", event.target.value)} /></label>
    <div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} disabled={busy || !value.agency_name.trim()} onClick={() => onSave(payload)}>{busy ? "Saving…" : "Save profile"}</button></div>
  </div>;
}

function SettingsForm({ settings, agencyId, onSave, busy }: { settings: AdminRow[]; agencyId: string; onSave: (payload: Record<string, unknown>) => void; busy: boolean }) {
  const initial = () => Object.fromEntries(["default_currency", "timezone", "notifications_enabled", "campaign_visibility"].map((key) => {
    const row = settings.find((setting) => textValue(setting, "key") === key);
    return [key, row ? String(row.value ?? "") : ""];
  }));
  const [value, setValue] = useState<Record<string, string>>(initial);
  const update = (key: string, next: string) => setValue((current) => ({ ...current, [key]: next }));
  const payload = Object.fromEntries(Object.entries(value).map(([key, next]) => [key, next === "" ? null : key === "notifications_enabled" ? next === "true" : next]));
  return <div className={styles.agencyFormGrid}>
    <label><span>Default currency</span><select value={value.default_currency} onChange={(event) => update("default_currency", event.target.value)}><option value="">Not configured / remove</option>{["INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD"].map((item) => <option key={item}>{item}</option>)}</select></label>
    <label><span>Timezone</span><select value={value.timezone} onChange={(event) => update("timezone", event.target.value)}><option value="">Not configured / remove</option>{["UTC", "Asia/Kolkata", "Asia/Dubai", "Europe/London", "America/New_York", "Australia/Sydney"].map((item) => <option key={item}>{item}</option>)}</select></label>
    <label><span>Notifications</span><select value={value.notifications_enabled} onChange={(event) => update("notifications_enabled", event.target.value)}><option value="">Not configured / remove</option><option value="true">Enabled</option><option value="false">Disabled</option></select></label>
    <label><span>Campaign visibility</span><select value={value.campaign_visibility} onChange={(event) => update("campaign_visibility", event.target.value)}><option value="">Not configured / remove</option><option value="private">Private</option><option value="shared">Shared</option></select></label>
    <p className={styles.queueLimitNote}>Only these non-secret settings are editable. Blank values remove the corresponding saved setting; no defaults are invented.</p>
    <div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} disabled={busy} onClick={() => onSave({ agencyId, settings: payload })}>{busy ? "Saving…" : "Save settings"}</button></div>
  </div>;
}

function RelationshipForm({ agencyId, onSave, busy }: { agencyId: string; onSave: (payload: Record<string, unknown>) => void; busy: boolean }) {
  const [kind, setKind] = useState("brand");
  const [targetId, setTargetId] = useState("");
  const [commissionRate, setCommissionRate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [responsibilities, setResponsibilities] = useState("");
  const submit = () => {
    const payload: Record<string, unknown> = { agencyId, targetId };
    if (kind === "creator" && commissionRate) payload.commissionRate = commissionRate;
    if (kind !== "campaign" && startDate) payload.startDate = startDate;
    if (kind !== "campaign" && endDate) payload.endDate = endDate;
    if (kind === "campaign" && responsibilities) payload.responsibilities = responsibilities;
    onSave({ kind, operation: "create", payload });
  };
  return <div className={styles.agencyFormGrid}>
    <label><span>Relationship type</span><select value={kind} onChange={(event) => setKind(event.target.value)}><option value="brand">Brand</option><option value="creator">Creator</option><option value="campaign">Campaign</option></select></label>
    <label><span>Existing Preview record UUID *</span><input required value={targetId} onChange={(event) => setTargetId(event.target.value)} placeholder="Explicit source record ID" /><small>No source record is changed or assigned automatically.</small></label>
    {kind === "creator" && <label><span>Commission rate (0–100)</span><input value={commissionRate} onChange={(event) => setCommissionRate(event.target.value)} placeholder="Optional" /></label>}
    {kind !== "campaign" && <><label><span>Start date</span><input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
    <label><span>End date</span><input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label></>}
    {kind === "campaign" && <label className={styles.agencyFormWide}><span>Responsibilities</span><textarea value={responsibilities} onChange={(event) => setResponsibilities(event.target.value)} /></label>}
    <div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} disabled={busy || !targetId.trim()} onClick={submit}>{busy ? "Saving…" : "Create relationship"}</button></div>
  </div>;
}

export function AgencyManagementView({ payload, filters, loading, busy, onFiltersChange, onApplyFilters, onMutation, onRetry }: Props) {
  const [createOpen, setCreateOpen] = useState(false);
  const [createValue, setCreateValue] = useState<Record<string, string>>({ agencyName: "", legalName: "", slug: "", businessEmail: "", ownerUserId: "", country: "", state: "", city: "", description: "" });
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<AdminModulePayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("viewer");
  const [reviewDecision, setReviewDecision] = useState("under_review");
  const [reviewReason, setReviewReason] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [removeMember, setRemoveMember] = useState<AdminRow | null>(null);
  const [relationshipReason, setRelationshipReason] = useState("");
  const [documentType, setDocumentType] = useState("registration");
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentTransferBusy, setDocumentTransferBusy] = useState(false);
  const [openingDocumentPath, setOpeningDocumentPath] = useState("");
  const documentInputRef = useRef<HTMLInputElement>(null);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true); setDetailError("");
    try {
      const result = await adminApi<AdminModulePayload>("agencies", { query: { agencyId: id } });
      if (result.module !== "agencies" || !result.data?.agency) throw new Error("The agency detail response was invalid.");
      setDetail(result);
    } catch (cause) {
      setDetail(null);
      setDetailError(cause instanceof Error ? cause.message : "The agency details could not be loaded.");
    } finally { setDetailLoading(false); }
  }, []);

  const run = async (body: Record<string, unknown>, refreshDetail = true) => {
    setWorking(true); setMessage(""); setError("");
    try {
      const result = await onMutation("agencies", body) as { message?: string };
      setMessage(result.message ?? "Agency operation completed and audited.");
      if (refreshDetail && selectedId) await loadDetail(selectedId);
      return result;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The agency operation could not be completed.");
      return null;
    } finally { setWorking(false); }
  };

  const create = async () => {
    const result = await run({ action: "create", payload: { ...createValue, businessEmail: createValue.businessEmail || null } }, false);
    if (result) { setCreateOpen(false); setCreateValue({ agencyName: "", legalName: "", slug: "", businessEmail: "", ownerUserId: "", country: "", state: "", city: "", description: "" }); onRetry(); }
  };
  const agencyId = textValue(record(detail?.data?.agency), "id") || selectedId;
  const data = record(detail?.data);
  const agency = record(data.agency);
  const capabilities = record(data.capabilities);
  const members = rows(data.members);
  const invitations = rows(data.invitations);
  const roles = rows(data.roles);
  const brands = rows(data.brands);
  const creators = rows(data.creators);
  const campaigns = rows(data.campaigns);
  const campaignTeam = rows(data.campaign_team);
  const activity = rows(data.activity);
  const audit = rows(data.audit);
  const reviews = rows(data.verification_reviews);
  const documents = rows(data.documents);
  const settings = rows(data.settings);
  const metrics = record(record(payload.data).metrics);
  const directoryCapabilities = record(record(payload.data).capabilities);
  const pagination = payload.pagination;

  const openDetail = (id: string) => { setActiveTab("overview"); setEditing(false); setDetail(null); setSelectedId(id); setMessage(""); setError(""); void loadDetail(id); };
  const closeDetail = () => { if (!working) { setActiveTab("overview"); setEditing(false); setSelectedId(""); setDetail(null); setDetailError(""); } };
  const saveProfile = (profilePayload: Record<string, unknown>) => { void run({ action: "update", payload: { ...profilePayload, agencyId } }).then((result) => { if (result) setEditing(false); }); };
  const saveRelationship = (input: Record<string, unknown>) => { void run({ action: "relationship", ...input }); };
  const saveSettings = (settingsPayload: Record<string, unknown>) => { void run({ action: "update_settings", payload: settingsPayload }); };

  const uploadAgencyDocument = async () => {
    if (!documentFile || !agencyId || documentTransferBusy || working) return;
    const allowedTypes = new Set(["application/pdf", "image/png", "image/jpeg"]);
    if (!allowedTypes.has(documentFile.type)) {
      setError("Choose a PDF, PNG or JPEG file.");
      return;
    }
    if (documentFile.size <= 0 || documentFile.size > 10 * 1024 * 1024) {
      setError("The document must be between 1 byte and 10 MB.");
      return;
    }
    const extension = documentFile.type === "application/pdf" ? "pdf" : documentFile.type === "image/png" ? "png" : "jpg";
    const objectPath = `${agencyId}/${crypto.randomUUID()}.${extension}`;
    setDocumentTransferBusy(true);
    setMessage("");
    setError("");
    let uploaded = false;
    try {
      const { error: uploadError } = await adminSupabase()
        .storage.from("agency-verification")
        .upload(objectPath, documentFile, {
          cacheControl: "3600",
          contentType: documentFile.type,
          upsert: false,
        });
      if (uploadError) throw new Error("The private document upload failed. Check your secure session and document permissions.");
      uploaded = true;
      const result = await run({
        action: "register_document",
        payload: { agencyId, documentType, objectPath },
      });
      if (!result) {
        const { error: cleanupError } = await adminSupabase().storage.from("agency-verification").remove([objectPath]);
        if (cleanupError) {
          setError("The file uploaded, but its metadata could not be saved and automatic cleanup failed. Contact an administrator with the agency ID.");
        }
        return;
      }
      setDocumentFile(null);
      if (documentInputRef.current) documentInputRef.current.value = "";
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The private document could not be uploaded.");
      if (uploaded) {
        try {
          const { error: cleanupError } = await adminSupabase().storage.from("agency-verification").remove([objectPath]);
          if (cleanupError) setError("The file uploaded, but registration failed and automatic cleanup failed. Contact an administrator with the agency ID.");
        } catch {
          setError("The file uploaded, but registration failed and automatic cleanup could not be completed. Contact an administrator with the agency ID.");
        }
      }
    } finally {
      setDocumentTransferBusy(false);
    }
  };

  const openAgencyDocument = async (objectPath: string) => {
    if (!objectPath || openingDocumentPath) return;
    setOpeningDocumentPath(objectPath);
    setError("");
    try {
      const { data: signed, error: signedError } = await adminSupabase()
        .storage.from("agency-verification")
        .createSignedUrl(objectPath, 60);
      if (signedError || !signed?.signedUrl) throw new Error("You do not have permission to open this private document, or the file is unavailable.");
      window.location.assign(signed.signedUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The private document could not be opened.");
    } finally {
      setOpeningDocumentPath("");
    }
  };

  const directoryColumns: Column[] = [
    { key: "agency_name", label: "Agency" }, { key: "slug", label: "Slug" },
    { key: "account_status", label: "Account", render: (row) => <StatusBadge status={textValue(row, "account_status") || "unknown"} /> },
    { key: "verification_status", label: "Verification", render: (row) => <StatusBadge status={textValue(row, "verification_status") || "unknown"} /> },
    { key: "member_count", label: "Team" }, { key: "created_at", label: "Created" },
  ];
  const tabItems = [
    { id: "overview", label: "Overview" },
    { id: "team", label: "Team & invitations", count: booleanValue(data.members_supported) ? members.length + invitations.length : undefined },
    { id: "relationships", label: "Relationships", count: booleanValue(data.relationships_supported) ? brands.length + creators.length + campaigns.length : undefined },
    { id: "verification", label: "Verification", count: booleanValue(data.verification_supported) ? reviews.length : undefined },
    { id: "activity", label: "Activity & audit", count: booleanValue(data.audit_supported) ? activity.length + audit.length : undefined },
    { id: "settings", label: "Settings", count: booleanValue(data.settings_supported) ? settings.length : undefined },
    { id: "documents", label: "Documents", count: booleanValue(data.documents_supported) ? documents.length : undefined },
  ];

  return <>
    <Feedback message={message} error={error} />
    <div className={styles.statsGrid}>{Object.entries(metrics).map(([key, value]) => <StatCard key={key} label={key.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase())} value={typeof value === "number" ? value : "—"} detail="Calculated from agency records" icon={key.includes("member") ? "user" : key.includes("verification") ? "shield" : "briefcase"} tone={key.includes("suspended") ? "terracotta" : "green"} />)}</div>
    <SectionCard title="Agency directory" description="Search, filter and paginate real agency records. Metrics are database aggregates, not demo counts." action={booleanValue(directoryCapabilities.create) ? <button type="button" className={styles.buttonPrimary} onClick={() => setCreateOpen(true)}>Create agency</button> : <span className={styles.queueLimitNote}>Agency creation is not authorized for this role.</span>}>
      <div className={styles.agencyToolbar}>
        <SearchInput value={filters.query} onChange={(query) => onFiltersChange({ ...filters, query, page: 1 })} placeholder="Search agencies…" label="Search agencies" />
        <label><span>Account</span><select value={filters.tab} onChange={(event) => onFiltersChange({ ...filters, tab: event.target.value, page: 1 })}><option value="all">All non-deleted</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="deleted">Deleted</option></select></label>
        <label><span>Verification</span><select value={filters.verification ?? ""} onChange={(event) => onFiltersChange({ ...filters, verification: event.target.value, page: 1 })}><option value="">Any</option>{["pending", "under_review", "verified", "rejected", "suspended"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select></label>
        <label><span>Sort</span><select value={filters.sort ?? "created_desc"} onChange={(event) => onFiltersChange({ ...filters, sort: event.target.value, page: 1 })}><option value="created_desc">Newest first</option><option value="created_asc">Oldest first</option><option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option><option value="verification_asc">Verification</option></select></label>
        <label><span>From</span><input type="date" value={filters.from} onChange={(event) => onFiltersChange({ ...filters, from: event.target.value, page: 1 })} /></label>
        <label><span>To</span><input type="date" value={filters.to} onChange={(event) => onFiltersChange({ ...filters, to: event.target.value, page: 1 })} /></label>
        <button type="button" className={styles.buttonPrimary} disabled={loading} onClick={() => onApplyFilters(filters)}>Apply filters</button>
      </div>
      <DataTable items={payload.rows} columns={directoryColumns} onView={(row) => openDetail(textValue(row, "id"))} viewLabel="Manage" />
      {pagination && pagination.totalPages > 1 && <div className={styles.pagination}><button type="button" className={styles.buttonSecondary} disabled={pagination.page <= 1 || loading} onClick={() => onApplyFilters({ ...filters, page: pagination.page - 1 })}>Previous</button><span>Page {pagination.page} / {pagination.totalPages} · {pagination.total} agencies</span><button type="button" className={styles.buttonSecondary} disabled={pagination.page >= pagination.totalPages || loading} onClick={() => onApplyFilters({ ...filters, page: pagination.page + 1 })}>Next</button></div>}
    </SectionCard>

    <DetailDrawer open={createOpen} title="Create an agency" eyebrow="Real records only" onClose={() => { if (!working) setCreateOpen(false); }} footer={<button type="button" className={styles.buttonSecondary} onClick={() => setCreateOpen(false)}>Cancel</button>}>
      <CreateAgencyForm value={createValue} onChange={setCreateValue} onSubmit={() => { void create(); }} busy={working || busy} />
    </DetailDrawer>

    <DetailDrawer open={Boolean(selectedId)} title={textValue(agency, "agency_name") || "Agency details"} eyebrow="Agency management" onClose={closeDetail} footer={<button type="button" className={styles.buttonSecondary} onClick={closeDetail}>Close</button>}>
      {detailLoading ? <LoadingSkeleton rows={4} /> : detailError ? <><Feedback error={detailError} /><button type="button" className={styles.buttonPrimary} onClick={() => { void loadDetail(selectedId); }}>Try again</button></> : detail ? <>
        <Tabs items={tabItems} active={activeTab} onChange={setActiveTab} label="Agency detail sections" />
        {activeTab === "overview" && <div className={styles.agencyDetailBody}>
          <SectionCard title="Profile" description="Only authorized profile fields are returned; tax identifiers and internal review notes are excluded."><dl className={styles.detailList}>{recordFields(agency).map((field) => <div className={styles.detailField} key={field.key}><dt className={styles.detailFieldLabel}>{field.label}</dt><dd className={styles.detailFieldValue}>{field.value}</dd></div>)}</dl></SectionCard>
          <div className={styles.reviewGrid}><SectionCard title="Real relationship counts" description="Counts come from the detail RPC."><dl className={styles.detailList}>{([["Team", agency.member_count], ["Brands", agency.brand_count], ["Creators", agency.creator_count], ["Campaigns", agency.campaign_count]] as [string, unknown][]).map(([label, value]) => <div className={styles.detailField} key={label}><dt>{label}</dt><dd>{value === null || value === undefined ? "Unavailable" : String(value)}</dd></div>)}</dl></SectionCard><SectionCard title="Authorized actions" description="Every action is rechecked by the server."><div className={styles.reviewActions}>{booleanValue(capabilities.update) && <button type="button" className={styles.buttonSecondary} onClick={() => setEditing((value) => !value)}>{editing ? "Close editor" : "Edit profile"}</button>}{booleanValue(capabilities.verify) && <button type="button" className={styles.buttonSecondary} onClick={() => setActiveTab("verification")}>Review verification</button>}{booleanValue(capabilities.suspend) && <><input aria-label="Suspension reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason for suspension" />{textValue(agency, "account_status") === "suspended" ? <button type="button" className={styles.buttonPrimary} disabled={working} onClick={() => { void run({ action: "reactivate", payload: { agencyId } }); }}>Reactivate</button> : <button type="button" className={styles.buttonDanger} disabled={working || !reason.trim()} onClick={() => { void run({ action: "suspend", payload: { agencyId, reason } }); }}>Suspend</button>}</>}{booleanValue(capabilities.delete) && <button type="button" className={styles.buttonDanger} onClick={() => setDeleteOpen(true)}>Soft delete</button>}</div></SectionCard></div>
          {editing && <SectionCard title="Edit profile" description="Changes are validated and audited on the server."><ProfileForm key={JSON.stringify(agency)} agency={agency} onSave={saveProfile} busy={working || busy} /></SectionCard>}
          {booleanValue(capabilities.ownership_transfer) && <SectionCard title="Transfer ownership" description="The new owner must already be an active member. This never changes platform roles."><div className={styles.agencyInlineForm}><input aria-label="New owner Auth user UUID" value={newOwner} onChange={(event) => setNewOwner(event.target.value)} placeholder="Active member Auth user UUID" /><button type="button" className={styles.buttonPrimary} disabled={working || !newOwner.trim()} onClick={() => { void run({ action: "transfer_ownership", payload: { agencyId, newOwnerUserId: newOwner } }).then((result) => { if (result) setNewOwner(""); }); }}>Transfer ownership</button></div></SectionCard>}
        </div>}
        {activeTab === "team" && <div className={styles.agencyDetailBody}>{!booleanValue(data.members_supported) ? <PermissionEmpty label="Team and invitations" /> : <>
          {booleanValue(capabilities.members_manage) && <SectionCard title="Invite a team member" description="Send a one-time invitation link to an existing, confirmed YaarLink Admin account. The recipient must sign in with this email and complete authenticator MFA; public Admin registration remains disabled."><div className={styles.agencyInlineForm}><input type="email" aria-label="Invitee email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="member@example.com" /><select aria-label="Agency role" value={inviteRole} onChange={(event) => setInviteRole(event.target.value)}>{roles.filter((role) => textValue(role, "key") !== "owner").map((role) => <option key={textValue(role, "key")} value={textValue(role, "key")}>{textValue(role, "name")}</option>)}</select><button type="button" className={styles.buttonPrimary} disabled={working || !inviteEmail.trim()} onClick={() => { void run({ action: "invite", payload: { agencyId, email: inviteEmail, role: inviteRole } }).then((result) => { if (result) setInviteEmail(""); }); }}>Create & send invitation</button></div></SectionCard>}
          <SectionCard title="Members" description={`${members.length} returned member rows`}><DataTable items={members} columns={[{ key: "member_name", label: "Member" }, { key: "member_email", label: "Email" }, { key: "agency_role", label: "Role" }, { key: "membership_status", label: "Status", render: (row) => <StatusBadge status={textValue(row, "membership_status") || "unknown"} /> }]} /></SectionCard>
          {booleanValue(capabilities.members_manage) && <SectionCard title="Member controls" description="Each row acts on its own member. Agency ownership must be transferred separately."><DataTable items={members} columns={[
            { key: "member_name", label: "Member" },
            { key: "agency_role", label: "Role / action", render: (member) => <div className={styles.agencyRowActions}><select key={`${textValue(member, "id")}:${textValue(member, "agency_role")}`} aria-label={`Role for ${textValue(member, "member_name") || textValue(member, "member_email") || textValue(member, "id")}`} disabled={working || textValue(member, "agency_role") === "owner"} defaultValue={textValue(member, "agency_role")} onChange={(event) => { void run({ action: "change_member_role", payload: { agencyId, memberId: textValue(member, "id"), role: event.target.value } }); }}>{textValue(member, "agency_role") === "owner" && <option value="owner">Agency owner</option>}{roles.filter((role) => textValue(role, "key") !== "owner").map((role) => <option key={textValue(role, "key")} value={textValue(role, "key")}>{textValue(role, "name")}</option>)}</select><button type="button" className={styles.buttonDanger} disabled={working || textValue(member, "agency_role") === "owner" || textValue(member, "membership_status") !== "active"} onClick={() => setRemoveMember(member)}>Remove</button></div> },
          ]} /></SectionCard>}
          <SectionCard title="Invitations" description="Token hashes and raw tokens are never returned."><DataTable items={invitations} columns={[{ key: "email", label: "Email" }, { key: "agency_role", label: "Role" }, { key: "status", label: "Status", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> }, { key: "expires_at", label: "Expires" }]} />{booleanValue(capabilities.members_manage) && invitations.length > 0 && <div className={styles.reviewActions}>{invitations.map((invitation) => <span key={textValue(invitation, "id")}><button type="button" className={styles.buttonSecondary} disabled={working || !["pending", "expired"].includes(textValue(invitation, "status"))} onClick={() => { void run({ action: "resend_invitation", payload: { agencyId, invitationId: textValue(invitation, "id") } }); }}>Resend invitation</button><button type="button" className={styles.buttonDanger} onClick={() => { void run({ action: "revoke_invitation", payload: { agencyId, invitationId: textValue(invitation, "id") } }); }}>Revoke</button></span>)}</div>}</SectionCard>
        </>}</div>}
        {activeTab === "relationships" && <div className={styles.agencyDetailBody}>{!booleanValue(data.relationships_supported) ? <PermissionEmpty label="Relationships" /> : <>
          {booleanValue(capabilities.relationships_manage) && <SectionCard title="Add an explicit relationship" description="Enter an existing marketplace record UUID. Existing records are not automatically associated."><RelationshipForm agencyId={agencyId} onSave={saveRelationship} busy={working || busy} /></SectionCard>}
          <SectionCard title="Brands" description={`${brands.length} returned relationships`}><DataTable items={brands} columns={[{ key: "brand_name", label: "Brand" }, { key: "status", label: "Relationship", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> }, { key: "start_date", label: "Start" }, { key: "end_date", label: "End" }]} /></SectionCard>
          <SectionCard title="Creators" description={`${creators.length} returned relationships`}><DataTable items={creators} columns={[
            { key: "creator_name", label: "Creator" },
            { key: "status", label: "Relationship", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> },
            { key: "commission_rate", label: "Commission" },
            { key: "actions", label: "Actions", render: (relationship) => booleanValue(capabilities.relationships_manage) && textValue(relationship, "status") === "requested" ? <div className={styles.agencyRowActions}><button type="button" className={styles.buttonSecondary} disabled={working} onClick={() => { void run({ action: "relationship", kind: "creator", operation: "approve", payload: { relationshipId: textValue(relationship, "id") } }); }}>Approve</button><input aria-label={`Rejection reason for ${textValue(relationship, "creator_name") || textValue(relationship, "id")}`} value={relationshipReason} onChange={(event) => setRelationshipReason(event.target.value)} placeholder="Rejection reason" /><button type="button" className={styles.buttonDanger} disabled={working || !relationshipReason.trim()} onClick={() => { void run({ action: "relationship", kind: "creator", operation: "reject", payload: { relationshipId: textValue(relationship, "id"), reason: relationshipReason } }).then((result) => { if (result) setRelationshipReason(""); }); }}>Reject</button></div> : null },
          ]} /></SectionCard>
          <SectionCard title="Campaigns" description={`${campaigns.length} returned relationships · ${campaignTeam.length} team assignments`}><DataTable items={campaigns} columns={[
            { key: "campaign_title", label: "Campaign" },
            { key: "status", label: "Relationship", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> },
            { key: "responsibilities", label: "Responsibilities" },
            { key: "actions", label: "Actions", render: (relationship) => booleanValue(capabilities.relationships_manage) ? <div className={styles.agencyRowActions}><select multiple aria-label={`Campaign team members for ${textValue(relationship, "campaign_title") || textValue(relationship, "id")}`} disabled={!members.some((member) => textValue(member, "membership_status") === "active")}>{members.filter((member) => textValue(member, "membership_status") === "active").map((member) => <option key={textValue(member, "id")} value={textValue(member, "id")}>{textValue(member, "member_name") || textValue(member, "member_email") || textValue(member, "id")}</option>)}</select><button type="button" className={styles.buttonSecondary} disabled={working} onClick={(event) => { const select = event.currentTarget.parentElement?.querySelector("select"); const ids = Array.from(select?.selectedOptions ?? []).map((option) => option.value); if (!ids.length) { setError("Select at least one active agency member for this campaign."); return; } void run({ action: "relationship", kind: "campaign", operation: "assign_team", payload: { relationshipId: textValue(relationship, "id"), memberIds: ids } }); }}>Assign team</button><button type="button" className={styles.buttonSecondary} disabled={working || !["assigned", "active"].includes(textValue(relationship, "status"))} onClick={() => { void run({ action: "relationship", kind: "campaign", operation: "end", payload: { relationshipId: textValue(relationship, "id") } }); }}>Complete</button></div> : null },
          ]} /></SectionCard>
          <SectionCard title="Campaign team" description={`${campaignTeam.length} returned assignments from agency-member rows`}>
            <DataTable items={campaignTeam} columns={[
              { key: "relationship_id", label: "Campaign relationship" },
              { key: "member_user_id", label: "Member Auth user" },
              { key: "agency_role", label: "Agency role" },
              { key: "performance_visibility", label: "Performance visible", render: (row) => row.performance_visibility === true ? "Yes" : "No" },
              { key: "actions", label: "Actions", render: (assignment) => booleanValue(capabilities.relationships_manage) ? <button type="button" className={styles.buttonDanger} disabled={working} onClick={() => { void run({ action: "relationship", kind: "campaign", operation: "remove_team", payload: { relationshipId: textValue(assignment, "relationship_id"), memberId: textValue(assignment, "member_id") } }); }}>Remove</button> : null },
            ]} />
          </SectionCard>
        </>}</div>}
        {activeTab === "verification" && <div className={styles.agencyDetailBody}>{!booleanValue(data.verification_supported) ? <PermissionEmpty label="Verification review history" /> : <SectionCard title="Verification history" description="Internal notes and checklists are visible only to authorized platform reviewers."><DataTable items={reviews} columns={[{ key: "status", label: "Decision", render: (row) => <StatusBadge status={textValue(row, "status") || "unknown"} /> }, { key: "reason", label: "Reason" }, { key: "reviewed_at", label: "Reviewed" }]} /></SectionCard>}{booleanValue(capabilities.verify) && <SectionCard title="Record a verification decision" description="Verification is a platform-admin capability, never an agency-owner capability."><div className={styles.agencyFormGrid}><label><span>Decision</span><select value={reviewDecision} onChange={(event) => setReviewDecision(event.target.value)}>{["pending", "under_review", "verified", "rejected"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select></label><label><span>Reason {reviewDecision === "rejected" ? "*" : "(optional)"}</span><textarea value={reviewReason} onChange={(event) => setReviewReason(event.target.value)} /></label><label className={styles.agencyFormWide}><span>Internal notes</span><textarea value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} /></label><div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} disabled={working || (reviewDecision === "rejected" && !reviewReason.trim())} onClick={() => { void run({ action: "review", payload: { agencyId, decision: reviewDecision, reason: reviewReason || null, internalNotes: reviewNotes || null } }).then((result) => { if (result) { setReviewReason(""); setReviewNotes(""); } }); }}>Save decision</button></div></div></SectionCard>}</div>}
        {activeTab === "activity" && <div className={styles.agencyDetailBody}>{!booleanValue(data.audit_supported) ? <PermissionEmpty label="Activity and audit" /> : <><SectionCard title="Agency activity" description="Append-only operational events; metadata is not exposed."><DataTable items={activity} columns={[{ key: "created_at", label: "When" }, { key: "action", label: "Action" }, { key: "entity_type", label: "Entity" }, { key: "actor_user_id", label: "Actor" }]} /></SectionCard><SectionCard title="Append-only audit" description="Privacy-safe audit metadata and outcomes; hashes and payloads are not returned."><DataTable items={audit} columns={[{ key: "occurred_at", label: "When" }, { key: "action", label: "Action" }, { key: "resource_type", label: "Resource" }, { key: "outcome", label: "Outcome", render: (row) => <StatusBadge status={textValue(row, "outcome") || "unknown"} /> }]} /></SectionCard></>}</div>}
        {activeTab === "settings" && <div className={styles.agencyDetailBody}>{!booleanValue(data.settings_supported) ? <PermissionEmpty label="Agency settings" /> : <SectionCard title="Agency settings" description="Saved non-secret preferences only; blank values remove a setting."><SettingsForm key={JSON.stringify(settings)} settings={settings} agencyId={agencyId} onSave={saveSettings} busy={working || busy} /></SectionCard>}</div>}
        {activeTab === "documents" && <div className={styles.agencyDetailBody}>{!booleanValue(data.documents_supported) ? <PermissionEmpty label="Private documents" /> : <><SectionCard title="Private verification documents" description="Files stay in a private Storage bucket. Access links are short-lived and are created only after the database rechecks your agency permissions and MFA session."><DataTable items={documents} columns={[{ key: "document_type", label: "Type" }, { key: "object_path", label: "Stored file" }, { key: "created_at", label: "Uploaded" }, { key: "access", label: "Access", render: (document) => booleanValue(capabilities.documents_read) ? <button type="button" className={styles.buttonSecondary} disabled={openingDocumentPath === textValue(document, "object_path")} onClick={() => { void openAgencyDocument(textValue(document, "object_path")); }}>{openingDocumentPath === textValue(document, "object_path") ? "Opening…" : "Open securely"}</button> : "Not authorized" }]} /></SectionCard>{booleanValue(capabilities.documents_manage) && <SectionCard title="Upload a verification document" description="PDF, PNG or JPEG only · maximum 10 MB. The file is uploaded privately and its metadata is registered against this agency."><div className={styles.agencyFormGrid}><label><span>Document type</span><select value={documentType} onChange={(event) => setDocumentType(event.target.value)}>{["registration", "gst", "pan", "trade_license", "tax_certificate", "identity", "ownership_proof", "other"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select></label><label><span>Choose file *</span><input ref={documentInputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)} /><small>{documentFile ? `${documentFile.name} · ${(documentFile.size / 1024 / 1024).toFixed(2)} MB` : "Nothing is uploaded until you select a file and choose Upload document."}</small></label><div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} disabled={working || documentTransferBusy || !documentFile} onClick={() => { void uploadAgencyDocument(); }}>{documentTransferBusy ? "Uploading…" : "Upload document"}</button></div></div></SectionCard>}</>}</div>}
      </> : <EmptyState title="Agency details are unavailable" description="The detail response did not contain an authorized agency profile." />}
    </DetailDrawer>

    <ConfirmationDialog open={deleteOpen} title="Soft-delete this agency?" description="This preserves business and audit history but hides the agency from the default directory. It does not delete Auth users or platform roles." confirmLabel="Soft delete agency" danger busy={working || busy} onConfirm={() => { void run({ action: "delete", payload: { agencyId, reason } }).then((result) => { if (result) { setDeleteOpen(false); closeDetail(); } }); }} onClose={() => { if (!working) setDeleteOpen(false); }} />
    <ConfirmationDialog open={Boolean(removeMember)} title="Remove this agency member?" description={removeMember ? `Remove ${textValue(removeMember, "member_name") || textValue(removeMember, "member_email") || textValue(removeMember, "id")} from this agency? Ownership must be transferred separately.` : ""} confirmLabel="Remove member" danger busy={working || busy} onConfirm={() => { if (removeMember) void run({ action: "remove_member", payload: { agencyId, memberId: textValue(removeMember, "id") } }).then((result) => { if (result) setRemoveMember(null); }); }} onClose={() => { if (!working) setRemoveMember(null); }} />
  </>;
}
