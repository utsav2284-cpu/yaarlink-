import { createHash, randomBytes } from "node:crypto";
import type { AdminContext } from "./admin-api";
import { AdminApiError } from "./admin-api";
import { sendAgencyInvitationEmail } from "./email";

export type AgencyDirectoryInput = {
  q: string;
  status: string;
  verification: string;
  sort: string;
  from: string | null;
  to: string | null;
  limit: number;
  offset: number;
};

export type AgencyMutationInput = {
  action: string;
  payload: Record<string, unknown>;
};

export type AgencyRelationshipInput = {
  kind: "brand" | "creator" | "campaign";
  operation: string;
  payload: Record<string, unknown>;
};

export type AgencyInvitationEmailInput = {
  to: string;
  agencyName: string;
  role: string;
  invitationUrl: string;
};

export type AgencyInvitationDependencies = {
  createToken: () => string;
  appUrl: () => string;
  sendInvitationEmail: (input: AgencyInvitationEmailInput) => Promise<void>;
};

type RecordValue = Record<string, unknown>;

const DIRECTORY_ROW_FIELDS = [
  "id", "agency_name", "legal_name", "slug", "description", "website", "business_email",
  "business_phone", "country", "state", "city", "business_type", "registration_number",
  "verification_status", "account_status", "onboarding_status", "created_at", "updated_at",
  "verified_at", "suspended_at", "suspension_reason", "member_count", "brand_count",
  "creator_count", "campaign_count",
] as const;
const METRIC_FIELDS = [
  "total_agencies", "active_agencies", "pending_verification", "verified_agencies",
  "suspended_agencies", "total_members", "managed_brands", "managed_creators", "active_campaigns",
] as const;
const CAPABILITY_FIELDS = [
  "create", "update", "verify", "suspend", "delete", "members_read", "members_manage",
  "relationships_read", "relationships_manage", "audit_read", "moderate", "ownership_transfer",
  "documents_read", "documents_manage", "settings_manage",
] as const;
const DETAIL_CAPABILITY_FIELDS = [
  "update", "verify", "suspend", "delete", "members_read", "members_manage",
  "relationships_read", "relationships_manage", "audit_read", "moderate", "ownership_transfer",
  "documents_read", "documents_manage", "settings_manage",
] as const;
const DETAIL_FLAG_FIELDS = [
  "members_supported", "relationships_supported", "audit_supported", "verification_supported",
  "documents_supported", "settings_supported",
] as const;

const DETAIL_FIELDS: Record<string, readonly string[]> = {
  agency: [
    "id", "agency_name", "legal_name", "slug", "description", "website", "business_email",
    "business_phone", "country", "state", "city", "address", "logo_url", "business_type",
    "registration_number", "verification_status", "account_status", "onboarding_status", "created_at",
    "updated_at", "created_by", "verified_by", "verified_at", "suspended_at", "suspension_reason",
    "rejection_reason", "member_count", "brand_count", "creator_count", "campaign_count",
  ],
  members: ["id", "agency_id", "user_id", "agency_role", "membership_status", "invited_by", "joined_at", "created_at", "updated_at", "removed_at", "member_email", "member_name"],
  invitations: ["id", "agency_id", "email", "invited_user_id", "agency_role", "status", "expires_at", "accepted_at", "revoked_at", "created_at", "updated_at"],
  roles: ["key", "name", "description"],
  brands: ["id", "agency_id", "brand_id", "brand_name", "brand_status", "status", "exclusive", "start_date", "end_date", "assigned_account_manager", "relationship_reference", "created_by", "created_at", "updated_at", "ended_at"],
  creators: ["id", "agency_id", "creator_id", "creator_name", "creator_status", "status", "exclusive", "contract_start_date", "contract_end_date", "commission_rate", "assigned_account_manager", "requested_by", "reviewed_by", "reviewed_at", "created_at", "updated_at", "ended_at"],
  campaigns: ["id", "agency_id", "campaign_id", "campaign_title", "business_name", "campaign_status", "status", "responsibilities", "performance_visibility", "assigned_by", "created_at", "updated_at", "started_at", "ended_at"],
  campaign_team: ["relationship_id", "member_id", "member_user_id", "agency_role", "responsibilities", "performance_visibility", "created_at"],
  activity: ["id", "agency_id", "actor_user_id", "action", "entity_type", "entity_id", "created_at"],
  audit: ["id", "agency_id", "actor_user_id", "action", "resource_type", "resource_id", "outcome", "occurred_at"],
  verification_reviews: ["id", "agency_id", "status", "checklist", "reviewer", "reviewed_at", "reason", "internal_notes", "created_at"],
  documents: ["id", "agency_id", "document_type", "object_path", "uploaded_by", "created_at"],
  settings: ["agency_id", "key", "value", "updated_by", "updated_at"],
};

function isRecord(value: unknown): value is RecordValue {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function messageOf(error: unknown): string {
  return error && typeof error === "object" && "message" in error ? String(error.message) : "";
}

function errorCode(error: unknown): string {
  if (!error || typeof error !== "object" || !("code" in error)) return "";
  return typeof error.code === "string" ? error.code : "";
}

function invalidResponse(fallback = "agency_rpc_failed"): never {
  throw new AdminApiError(502, fallback, "The agency service returned an invalid response. No substitute data was returned.");
}

function agencyRpc(context: AdminContext, functionName: string, args: Record<string, unknown>) {
  // Production PostgREST exposes only narrow public wrappers; Preview keeps
  // its isolated admin schema RPC surface.
  return context.production
    ? context.client.rpc(`production_admin_${functionName}`, args)
    : context.client.schema("admin").rpc(functionName, args);
}

function throwRpcError(error: unknown, fallback = "agency_rpc_failed"): never {
  const message = messageOf(error);
  const code = errorCode(error);
  if (message.includes("unauthenticated")) {
    throw new AdminApiError(401, "admin_auth_required", "A valid agency session is required.");
  }
  if (message.includes("invitation_requires_aal2_mfa")) {
    throw new AdminApiError(403, "aal2_required", "Two-factor authentication is required to accept an agency invitation.");
  }
  if (message.includes("invitee_auth_user_required")) {
    throw new AdminApiError(409, "invitee_auth_user_required", "This email does not have an existing YaarLink Admin account. The invitee must activate a confirmed Admin account before you can invite them to an agency.");
  }
  if (message.includes("invitee_email_unverified") || /invitation_(?:identity|user|email)_mismatch/.test(message)) {
    throw new AdminApiError(403, "admin_permission_denied", "The invitation identity or confirmed email does not match this session.");
  }
  if (message.includes("not_authorized") || message.includes("permission_denied")) {
    throw new AdminApiError(403, "admin_permission_denied", "Your current role does not allow this agency operation.");
  }
  if (["PGRST106", "PGRST202", "PGRST203"].includes(code)
    || /could not find the (function|table)|schema must be one of|agency_schema_not_connected/i.test(message)) {
    throw new AdminApiError(503, "agency_schema_not_available", "The agency backend is not connected to this environment. No substitute data was returned.");
  }
  if (/validation_failed|unsupported_action|unsupported_relationship_action|invalid_agency|invalid_id|invalid_.*(?:status|sort|pagination|date|settings|document|relationship|commission|invitation|checklist)|reason_required|owner_required|invalid_owner|invalid_member|invalid_relationship|invalid_campaign_team|invalid_invitation|invitation_token_invalid|document_object_not_owned/i.test(message)) {
    throw new AdminApiError(400, "agency_validation_failed", "The agency request failed validation. Review the supplied fields and try again.");
  }
  if (/invalid_.*transition|agency_suspended|agency_not_found|agency_slug_taken|duplicate_|cross_agency|membership_|invitation_|relationship_not_found|agency_member_not_found|new_owner_must|use_transfer_ownership|owner_must|agency_requires/i.test(message)) {
    throw new AdminApiError(409, "agency_conflict", "The agency record state changed or the requested transition is not allowed. Refresh and try again.");
  }
  throw new AdminApiError(502, fallback, "The agency service could not complete the request. No substitute data was returned.");
}

/** Allow only reviewed scalar fields plus explicitly reviewed JSON values. */
function allowlistedObject(value: unknown, fields: readonly string[], jsonFields: readonly string[] = []): RecordValue | null {
  if (!isRecord(value)) return null;
  const result: RecordValue = {};
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) continue;
    const fieldValue = value[field];
    if (fieldValue === null || ["string", "number", "boolean"].includes(typeof fieldValue)) {
      result[field] = fieldValue;
      continue;
    }
    if (jsonFields.includes(field) && fieldValue !== undefined && typeof fieldValue === "object") {
      // JSON is bounded by the RPC and is only allowed for reviewed settings,
      // checklist and updated-key fields. Never forward arbitrary nested data.
      try {
        const serialized = JSON.stringify(fieldValue);
        if (serialized && serialized.length <= 16_384) result[field] = fieldValue;
        else return null;
      } catch {
        return null;
      }
      continue;
    }
    return null;
  }
  return result;
}

function allowlistedRows(value: unknown, fields: readonly string[], jsonFields: readonly string[] = []): RecordValue[] | null {
  if (!Array.isArray(value)) return null;
  const rows: RecordValue[] = [];
  for (const row of value) {
    const allowed = allowlistedObject(row, fields, jsonFields);
    if (!allowed) return null;
    rows.push(allowed);
  }
  return rows;
}

function booleanMap(value: unknown, fields: readonly string[]): RecordValue | null {
  if (!isRecord(value)) return null;
  const result: RecordValue = {};
  for (const field of fields) {
    if (typeof value[field] !== "boolean") return null;
    result[field] = value[field];
  }
  return result;
}

function numberMap(value: unknown, fields: readonly string[]): RecordValue | null {
  if (!isRecord(value)) return null;
  const result: RecordValue = {};
  for (const field of fields) {
    const fieldValue = value[field];
    if (typeof fieldValue !== "number" || !Number.isSafeInteger(fieldValue) || fieldValue < 0) return null;
    result[field] = fieldValue;
  }
  return result;
}

function nonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export async function getAgencyDirectory(context: AdminContext, input: AgencyDirectoryInput): Promise<RecordValue> {
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 50 || !Number.isInteger(input.offset) || input.offset < 0 || input.offset > 100000) {
    throw new AdminApiError(400, "invalid_pagination", "Agency pagination values are invalid.");
  }
  const result = await agencyRpc(context, "agency_directory", {
    p_filters: {
      q: input.q,
      status: input.status,
      verification: input.verification,
      sort: input.sort,
      from: input.from,
      to: input.to,
      limit: input.limit,
      offset: input.offset,
    },
  });
  if (result.error) throwRpcError(result.error);
  if (!isRecord(result.data) || !nonNegativeInteger(result.data.total)) invalidResponse();
  const rows = allowlistedRows(result.data.rows, DIRECTORY_ROW_FIELDS);
  const metrics = numberMap(result.data.metrics, METRIC_FIELDS);
  const capabilities = booleanMap(result.data.capabilities, CAPABILITY_FIELDS);
  if (!rows || !metrics || !capabilities || !nonNegativeInteger(result.data.page)
    || !nonNegativeInteger(result.data.page_size) || !nonNegativeInteger(result.data.total_pages)
    || rows.some((row) => typeof row.id !== "string" || row.id.length === 0)) invalidResponse();
  return {
    rows,
    total: result.data.total,
    metrics,
    capabilities,
    limit: input.limit,
    offset: input.offset,
    page: result.data.page,
    page_size: result.data.page_size,
    total_pages: result.data.total_pages,
  };
}

export async function getAgencyDetails(context: AdminContext, agencyId: string): Promise<RecordValue> {
  const result = await agencyRpc(context, "agency_details", { p_agency_id: agencyId });
  if (result.error) throwRpcError(result.error, "agency_details_failed");
  if (!isRecord(result.data)) invalidResponse("agency_details_failed");
  const agency = allowlistedObject(result.data.agency, DETAIL_FIELDS.agency);
  if (!agency || typeof agency.id !== "string" || agency.id !== agencyId) invalidResponse("agency_details_failed");
  const rows: RecordValue = { agency };
  for (const [key, fields] of Object.entries(DETAIL_FIELDS)) {
    if (key === "agency") continue;
    const jsonFields = key === "verification_reviews" ? ["checklist"] : key === "settings" ? ["value"] : [];
    const normalized = allowlistedRows(result.data[key], fields, jsonFields);
    if (!normalized) invalidResponse("agency_details_failed");
    rows[key] = normalized;
  }
  const capabilities = booleanMap(result.data.capabilities, DETAIL_CAPABILITY_FIELDS);
  const flags = booleanMap(result.data, DETAIL_FLAG_FIELDS);
  if (!capabilities || !flags) invalidResponse("agency_details_failed");
  rows.capabilities = capabilities;
  Object.assign(rows, flags);
  return rows;
}

function normalizeMutation(value: unknown): RecordValue & { id: string } {
  const normalized = allowlistedObject(value, [
    "id", "agency_id", "updated", "verification_status", "account_status", "deleted", "flagged",
    "status", "expires_at", "delivery", "role", "new_owner_user_id", "updated_keys", "assigned_count",
    "removed", "already_member", "membership_status", "membership_id", "document_type",
  ], ["updated_keys"]);
  if (!normalized || typeof normalized.id !== "string" || normalized.id.length === 0) {
    invalidResponse("agency_mutation_failed");
  }
  return { ...normalized, id: normalized.id as string };
}

const defaultAgencyInvitationDependencies: AgencyInvitationDependencies = {
  createToken: () => randomBytes(32).toString("base64url"),
  appUrl: () => {
    const configured = process.env.APP_URL?.trim();
    if (configured) return configured;
    if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
    if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
    return "https://www.theyaar.com";
  },
  sendInvitationEmail: sendAgencyInvitationEmail,
};

function agencyInvitationOrigin(appUrl: string): string {
  let origin: URL;
  try {
    origin = new URL(appUrl);
  } catch {
    throw new AdminApiError(503, "agency_invitation_url_not_configured", "Agency invitation email is not configured for this deployment.");
  }
  if (origin.protocol !== "https:" && origin.hostname !== "localhost" && origin.hostname !== "127.0.0.1") {
    throw new AdminApiError(503, "agency_invitation_url_not_configured", "Agency invitation email requires a secure application URL.");
  }
  return origin.origin;
}

function agencyInvitationUrl(origin: string, invitationId: string, token: string): string {
  const link = new URL(`/admin/agency-invitation?id=${encodeURIComponent(invitationId)}`, origin);
  // Keep the bearer token in the URL fragment so it is never sent in HTTP
  // requests, server logs, referrer headers, or analytics query strings.
  link.hash = new URLSearchParams({ token }).toString();
  return link.toString();
}

async function invitationContext(
  context: AdminContext,
  input: AgencyMutationInput,
): Promise<{ agencyName: string; to: string; role: string }> {
  const agencyId = typeof input.payload.agencyId === "string" ? input.payload.agencyId : "";
  if (!agencyId) throw new AdminApiError(400, "invalid_agency_id", "An agency ID is required for this invitation.");
  const details = await getAgencyDetails(context, agencyId);
  const agency = isRecord(details.agency) ? details.agency : {};
  let to = "";
  let role = "";
  if (input.action === "invite") {
    to = typeof input.payload.email === "string" ? input.payload.email.trim().toLowerCase() : "";
    role = typeof input.payload.role === "string" ? input.payload.role.trim() : "";
  } else {
    const invitationId = typeof input.payload.invitationId === "string" ? input.payload.invitationId : "";
    const invitations = Array.isArray(details.invitations) ? details.invitations as RecordValue[] : [];
    const invitation = invitations.find((row) => row.id === invitationId);
    if (!invitation) throw new AdminApiError(404, "agency_invitation_not_found", "The invitation was not found in this agency. Refresh the details and try again.");
    if (invitation.status !== "pending" && invitation.status !== "expired") {
      throw new AdminApiError(409, "agency_invitation_not_resendable", "Only pending or expired invitations can be resent.");
    }
    to = typeof invitation.email === "string" ? invitation.email.trim().toLowerCase() : "";
    role = typeof invitation.agency_role === "string" ? invitation.agency_role : "";
  }
  if (!to || !to.includes("@") || !role) {
    throw new AdminApiError(400, "invalid_agency_invitation", "A valid invitee email and agency role are required.");
  }
  return {
    agencyName: typeof agency.agency_name === "string" ? agency.agency_name : "YaarLink agency",
    to,
    role,
  };
}

export async function mutateAgency(
  context: AdminContext,
  input: AgencyMutationInput,
  invitationDependencies: Partial<AgencyInvitationDependencies> = {},
): Promise<RecordValue> {
  if (!input.action || !isRecord(input.payload)) throw new AdminApiError(400, "invalid_agency_payload", "An agency action and JSON payload are required.");

  const shouldSendInvitation = input.action === "invite" || input.action === "resend_invitation";
  const delivery = shouldSendInvitation ? await invitationContext(context, input) : null;
  const dependencies = { ...defaultAgencyInvitationDependencies, ...invitationDependencies };
  // Validate the public URL before committing the invitation. A bad APP_URL
  // must not create an unusable pending invitation.
  const invitationOrigin = delivery ? agencyInvitationOrigin(dependencies.appUrl()) : "";
  let payload = input.payload;
  let invitationToken = "";
  if (delivery) {
    invitationToken = dependencies.createToken();
    if (typeof invitationToken !== "string" || invitationToken.length < 32 || !/^[A-Za-z0-9_-]+$/.test(invitationToken)) {
      throw new AdminApiError(500, "agency_invitation_token_failed", "A secure invitation token could not be generated.");
    }
    payload = { ...input.payload, tokenHash: createHash("sha256").update(invitationToken, "utf8").digest("hex") };
  }

  const result = await agencyRpc(context, "agency_mutate", {
    p_action: input.action,
    p_payload: payload,
  });
  if (result.error) throwRpcError(result.error, "agency_mutation_failed");
  const normalized = normalizeMutation(result.data);
  if (!delivery) return normalized;

  try {
    await dependencies.sendInvitationEmail({
      to: delivery.to,
      agencyName: delivery.agencyName,
      role: delivery.role,
      invitationUrl: agencyInvitationUrl(invitationOrigin, normalized.id, invitationToken),
    });
    return { ...normalized, delivery: "sent" };
  } catch {
    // The database invitation and its token digest are already committed.
    // Resending rotates the digest and creates a new one-time link; no raw
    // token is returned to the caller, including on mail-provider failures.
    return { ...normalized, delivery: "failed" };
  }
}

export async function mutateAgencyRelationship(context: AdminContext, input: AgencyRelationshipInput): Promise<RecordValue> {
  if (!["brand", "creator", "campaign"].includes(input.kind) || !input.operation || !isRecord(input.payload)) {
    throw new AdminApiError(400, "invalid_agency_payload", "A relationship kind, operation and JSON payload are required.");
  }
  const result = await agencyRpc(context, "agency_relationship_mutate", {
    p_kind: input.kind,
    p_operation: input.operation,
    p_payload: input.payload,
  });
  if (result.error) throwRpcError(result.error, "agency_relationship_failed");
  return normalizeMutation(result.data);
}

export async function registerAgencyDocument(context: AdminContext, payload: Record<string, unknown>): Promise<RecordValue> {
  if (!isRecord(payload)) throw new AdminApiError(400, "invalid_agency_payload", "A document payload is required.");
  const result = await agencyRpc(context, "agency_register_document", { p_payload: payload });
  if (result.error) throwRpcError(result.error, "agency_document_failed");
  return normalizeMutation(result.data);
}
