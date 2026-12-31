import type { QueryConfig } from "pg";
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
} from "drizzle-orm";
import { db, getPool } from "./db";
import {
  applications,
  auditEvents,
  brands,
  campaigns,
  creators,
  notifications,
  reports,
  settings as settingsTable,
  userSessions,
  users,
} from "./db/schema";
import { assertAdminDatabaseTarget } from "./admin-database-target";
import type { AdminContext } from "./admin-api";
import { AdminApiError } from "./admin-api";
import { recordAuditEvent } from "./audit-events";
import {
  getCampaignExpiryPolicy,
  PLATFORM_SETTINGS_ENTITY_ID,
  upsertCampaignExpiryPolicy,
  validCampaignExpiryPolicy,
  type CampaignExpiryPolicy,
} from "./platform-settings";

export type AdminRecord = Record<string, unknown>;

function assertDatabase(): void {
  assertAdminDatabaseTarget();
}

function rows<T extends AdminRecord>(value: T[] | undefined): T[] {
  return value ?? [];
}

/** Applications are proposals/engagement records, not a separate payment or deliverable system. */
export async function listCollaborations(): Promise<AdminRecord[]> {
  assertDatabase();
  return rows(await db
    .select({
      id: applications.id,
      campaign_id: applications.campaignId,
      creator_id: applications.creatorId,
      user_id: applications.userId,
      creator_name: applications.creatorName,
      campaign_title: campaigns.title,
      status: applications.status,
      quote_amount: applications.quoteAmount,
      proposed_timeline_days: applications.proposedTimelineDays,
      proposed_timeline: applications.proposedTimeline,
      decision_note: applications.decisionNote,
      created_at: applications.createdAt,
      updated_at: applications.updatedAt,
    })
    .from(applications)
    .innerJoin(campaigns, eq(applications.campaignId, campaigns.id))
    .innerJoin(creators, eq(applications.creatorId, creators.id))
    .innerJoin(users, eq(applications.userId, users.id))
    .orderBy(desc(applications.createdAt))
    .limit(200));
}

export async function listBrands(): Promise<AdminRecord[]> {
  assertDatabase();
  return rows(await db
    .select({
      id: brands.id,
      user_id: brands.userId,
      name: brands.name,
      email: brands.email,
      phone: brands.phone,
      status: brands.status,
      created_at: brands.createdAt,
      updated_at: brands.updatedAt,
      owner_name: users.name,
      owner_email: users.email,
      account_role: users.role,
    })
    .from(brands)
    .leftJoin(users, eq(brands.userId, users.id))
    .orderBy(desc(brands.createdAt))
    .limit(200));
}

export async function listUsers(): Promise<AdminRecord[]> {
  assertDatabase();
  const now = new Date();
  const [accountRows, sessionRows] = await Promise.all([
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        email_verified_at: users.emailVerifiedAt,
        created_at: users.createdAt,
        updated_at: users.updatedAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(200),
    db
      .select({ user_id: userSessions.userId, value: count() })
      .from(userSessions)
      .where(and(isNull(userSessions.revokedAt), gt(userSessions.expiresAt, now)))
      .groupBy(userSessions.userId),
  ]);
  const sessionCounts = new Map(sessionRows.map((row) => [row.user_id, Number(row.value)]));
  return accountRows.map((row) => ({ ...row, active_sessions: sessionCounts.get(row.id) ?? 0 }));
}

export async function listReports(): Promise<{ rows: AdminRecord[]; history: AdminRecord[] }> {
  assertDatabase();
  const reportRows = rows(await db
    .select({
      id: reports.id,
      target_type: reports.targetType,
      target_id: reports.targetId,
      reporter_user_id: reports.reporterUserId,
      reporter_name: reports.reporterName,
      reporter_contact: reports.reporterContact,
      reason: reports.reason,
      details: reports.details,
      status: reports.status,
      admin_note: reports.adminNote,
      created_at: reports.createdAt,
      updated_at: reports.updatedAt,
      resolved_at: reports.resolvedAt,
    })
    .from(reports)
    .orderBy(desc(reports.createdAt))
    .limit(200));

  const creatorIds = [...new Set(reportRows.filter((row) => row.target_type === "creator").map((row) => String(row.target_id)))];
  const campaignIds = [...new Set(reportRows.filter((row) => row.target_type === "campaign").map((row) => String(row.target_id)))];
  const [creatorRows, campaignRows] = await Promise.all([
    creatorIds.length ? db.select({ id: creators.id, name: creators.name }).from(creators).where(inArray(creators.id, creatorIds)) : [],
    campaignIds.length ? db.select({ id: campaigns.id, title: campaigns.title }).from(campaigns).where(inArray(campaigns.id, campaignIds)) : [],
  ]);
  const creatorNames = new Map(creatorRows.map((row) => [row.id, row.name]));
  const campaignTitles = new Map(campaignRows.map((row) => [row.id, row.title]));
  const enriched = reportRows.map((row) => ({
    ...row,
    target_title: row.target_type === "creator" ? creatorNames.get(String(row.target_id)) ?? "Creator no longer available" : campaignTitles.get(String(row.target_id)) ?? "Campaign no longer available",
  }));

  const reportIds = enriched.map((row) => String(row.id));
  const history = reportIds.length ? rows(await db
    .select({
      id: auditEvents.id,
      entity_id: auditEvents.entityId,
      action: auditEvents.action,
      from_status: auditEvents.fromStatus,
      to_status: auditEvents.toStatus,
      changed_fields: auditEvents.changedFields,
      created_at: auditEvents.createdAt,
    })
    .from(auditEvents)
    .where(and(eq(auditEvents.entityType, "report"), inArray(auditEvents.entityId, reportIds)))
    .orderBy(desc(auditEvents.createdAt))
    .limit(500)) : [];
  return { rows: enriched, history };
}

export async function decideReport(context: AdminContext, id: string, decision: string, note: string): Promise<AdminRecord> {
  assertDatabase();
  if (decision !== "resolve" && decision !== "dismiss") {
    throw new AdminApiError(400, "invalid_decision", "Choose resolve or dismiss.");
  }
  if (!note) throw new AdminApiError(400, "reason_required", "A moderation note is required.");
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!current) throw new AdminApiError(404, "report_not_found", "The report no longer exists.");
    if (current.status !== "open") throw new AdminApiError(409, "report_already_decided", "This report has already been decided. Refresh and try again.");
    const nextStatus = decision === "resolve" ? "resolved" : "dismissed";
    const [updated] = await tx
      .update(reports)
      .set({ status: nextStatus, adminNote: note, resolvedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(reports.id, id), eq(reports.status, "open")))
      .returning({
        id: reports.id,
        status: reports.status,
        admin_note: reports.adminNote,
        resolved_at: reports.resolvedAt,
        updated_at: reports.updatedAt,
      });
    if (!updated) throw new AdminApiError(409, "report_already_decided", "This report changed before the decision was saved.");
    await recordAuditEvent(tx, {
      actorType: "admin",
      entityType: "report",
      entityId: id,
      action: `report.${decision}`,
      fromStatus: current.status,
      toStatus: nextStatus,
      changedFields: ["status", "admin_note", "resolved_at"],
      metadata: { decision, admin_auth_user_id: context.identity.sub },
    });
    return updated;
  });
}

export async function revokeUserSessions(context: AdminContext, userId: string): Promise<{ revoked: number }> {
  assertDatabase();
  const now = new Date();
  return db.transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
    if (!user) throw new AdminApiError(404, "user_not_found", "The account no longer exists.");
    const revoked = await tx
      .update(userSessions)
      .set({ revokedAt: now })
      .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt), gt(userSessions.expiresAt, now)))
      .returning({ id: userSessions.id });
    await recordAuditEvent(tx, {
      actorType: "admin",
      entityType: "user",
      entityId: userId,
      action: "user.sessions_revoked",
      changedFields: ["revoked_at"],
      metadata: { revoked_count: revoked.length, admin_auth_user_id: context.identity.sub },
    });
    return { revoked: revoked.length };
  });
}

export async function listNotifications(): Promise<AdminRecord[]> {
  assertDatabase();
  return rows(await db
    .select({
      id: notifications.id,
      user_id: notifications.userId,
      kind: notifications.kind,
      campaign_id: notifications.campaignId,
      application_id: notifications.applicationId,
      campaign_title: notifications.campaignTitle,
      actor_name: notifications.actorName,
      application_status: notifications.applicationStatus,
      read_at: notifications.readAt,
      created_at: notifications.createdAt,
      user_name: users.name,
      user_email: users.email,
    })
    .from(notifications)
    .leftJoin(users, eq(notifications.userId, users.id))
    .orderBy(desc(notifications.createdAt))
    .limit(200));
}

export async function getSettings(): Promise<{ policy: CampaignExpiryPolicy; updated_at: Date | null }> {
  assertDatabase();
  const [policy, stored] = await Promise.all([
    getCampaignExpiryPolicy(),
    db.select({ key: settingsTable.key, updated_at: settingsTable.updatedAt }).from(settingsTable),
  ]);
  const updated = stored.map((row) => row.updated_at).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  return { policy, updated_at: updated };
}

export async function saveSettings(context: AdminContext, value: unknown): Promise<CampaignExpiryPolicy> {
  assertDatabase();
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AdminApiError(400, "validation_failed", "Settings must be a JSON object.");
  }
  const input = value as Record<string, unknown>;
  const policy: CampaignExpiryPolicy = {
    defaultExpiryDays: input.defaultExpiryDays as number,
    maxExpiryDays: input.maxExpiryDays as number,
  };
  if (!validCampaignExpiryPolicy(policy)) {
    throw new AdminApiError(400, "invalid_settings", "Default expiry must be 7–90 days; maximum expiry must be at least the default and no more than 365 days.");
  }
  await db.transaction(async (tx) => {
    await upsertCampaignExpiryPolicy(tx, policy);
    await recordAuditEvent(tx, {
      actorType: "admin",
      entityType: "setting",
      entityId: PLATFORM_SETTINGS_ENTITY_ID,
      action: "settings.campaign_expiry_updated",
      changedFields: ["campaign_default_expiry_days", "campaign_max_expiry_days"],
      metadata: { default_expiry_days: policy.defaultExpiryDays, max_expiry_days: policy.maxExpiryDays, admin_auth_user_id: context.identity.sub },
    });
  });
  return policy;
}

type MetricName = "users" | "creators" | "campaigns" | "applications" | "reports" | "notifications";
const METRIC_TABLES: Record<MetricName, string> = {
  users: "users",
  creators: "creators",
  campaigns: "campaigns",
  applications: "applications",
  reports: "reports",
  notifications: "notifications",
};

async function metricSeries(table: string, from: Date, to: Date): Promise<AdminRecord[]> {
  // Table names come only from the fixed METRIC_TABLES map above.
  const query = {
    text: `select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*)::int as value
      from ${table}
      where created_at >= $1 and created_at < $2
      group by 1 order by 1`,
    values: [from.toISOString(), to.toISOString()],
    query_timeout: 10_000,
  } as QueryConfig<[string, string]>;
  const result = await getPool().query<AdminRecord, [string, string]>(query);
  return result.rows;
}

export async function getAnalytics(from: Date, to: Date): Promise<{ series: AdminRecord[]; totals: Record<string, number>; range: { from: string; to: string } }> {
  assertDatabase();
  // `to` is already the exclusive end supplied by dateRange(). Do not add
  // another day here; doing so would include an extra calendar day.
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from.getTime() >= to.getTime() || to.getTime() - from.getTime() > 367 * 86_400_000) {
    throw new AdminApiError(400, "invalid_date_range", "Choose a valid date range of 366 days or fewer.");
  }
  const range = { from, to };
  const entries: AdminRecord[][] = await Promise.all((Object.entries(METRIC_TABLES) as [MetricName, string][]).map(async ([metric, table]): Promise<AdminRecord[]> => {
    const values = await metricSeries(table, range.from, range.to);
    return values.map((row): AdminRecord => ({ ...row, metric }));
  }));
  const series: AdminRecord[] = entries.flat();
  const totals: Record<string, number> = {};
  for (const [metric] of Object.entries(METRIC_TABLES)) {
    totals[metric] = series.filter((row) => row.metric === metric).reduce((sum, row) => sum + Number(row.value), 0);
  }
  return { series, totals, range: { from: range.from.toISOString().slice(0, 10), to: new Date(range.to.getTime() - 1).toISOString().slice(0, 10) } };
}

type AuditFilters = { query?: string; action?: string; from?: Date | null; to?: Date | null; limit: number; offset: number };

/** Read only field names/statuses from audit_events; never export free-text diffs. */
export async function searchAppAudit(filters: AuditFilters): Promise<{ rows: AdminRecord[]; total: number }> {
  assertDatabase();
  const query = filters.query ?? "";
  const action = filters.action ?? "";
  const from = filters.from?.toISOString() ?? null;
  const to = filters.to?.toISOString() ?? null;
  const values = [query, action, from, to, filters.limit, filters.offset] as const;
  const filteredSql = `
    select id::text as id, created_at as occurred_at, actor_type, actor_user_id::text as actor_user_id,
      entity_type, entity_id::text as entity_id, action, from_status, to_status,
      'success'::text as outcome, changed_fields, 'app'::text as source
    from audit_events
    where ($1 = '' or action ilike '%' || $1 || '%' or entity_type ilike '%' || $1 || '%' or entity_id::text ilike '%' || $1 || '%')
      and ($2 = '' or action ilike '%' || $2 || '%')
      and ($3::timestamptz is null or created_at >= $3::timestamptz)
      and ($4::timestamptz is null or created_at < $4::timestamptz)
    union all
    select id::text as id, created_at as occurred_at, 'admin'::text as actor_type, null::text as actor_user_id,
      entity, entity_id::text as entity_id, action, null::text as from_status, null::text as to_status,
      outcome, '[]'::jsonb as changed_fields, 'legacy'::text as source
    from admin_audit_logs
    where ($1 = '' or action ilike '%' || $1 || '%' or entity ilike '%' || $1 || '%' or entity_id::text ilike '%' || $1 || '%')
      and ($2 = '' or action ilike '%' || $2 || '%')
      and ($3::timestamptz is null or created_at >= $3::timestamptz)
      and ($4::timestamptz is null or created_at < $4::timestamptz)
  `;
  const countQuery = {
    text: `select count(*)::int as total from (${filteredSql}) filtered`,
    values: [...values.slice(0, 4)],
    query_timeout: 10_000,
  } as QueryConfig;
  const pageQuery = {
    text: `select * from (${filteredSql}) filtered order by occurred_at desc limit $5 offset $6`,
    values: [...values],
    query_timeout: 10_000,
  } as QueryConfig;
  const [countResult, pageResult] = await Promise.all([
    getPool().query<AdminRecord>(countQuery),
    getPool().query<AdminRecord>(pageQuery),
  ]);
  return { rows: pageResult.rows, total: Number(countResult.rows[0]?.total ?? 0) };
}
