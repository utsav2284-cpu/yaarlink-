/**
 * The single source of truth for the real /admin module registry.
 *
 * IDs are used in same-origin API URLs; labels are used in the existing
 * editorial navigation. No module is implemented by falling back to another
 * module's queue. Capability metadata describes the backend contract, not a
 * claim that a particular environment has connected it.
 */
export const ADMIN_MODULE_DEFINITIONS = [
  {
    id: "overview",
    label: "Overview",
    group: "Workspace",
    icon: "overview",
    permission: "dashboard.view",
    description: "Operational KPIs, review queues, recent activity and alerts from the connected services.",
  },
  {
    id: "creators",
    label: "Creators",
    group: "Marketplace",
    icon: "creators",
    permission: "creators.review",
    description: "Creator profiles, verification state and authorized marketplace review history.",
  },
  {
    id: "campaigns",
    label: "Campaigns",
    group: "Marketplace",
    icon: "campaigns",
    permission: "campaigns.review",
    description: "Campaign briefs, deadlines and authorized approval or rejection workflows.",
  },
  {
    id: "collaborations",
    label: "Collaborations & Deals",
    group: "Marketplace",
    icon: "briefcase",
    permission: "campaigns.read",
    description: "Actual application and proposal records. Deliverables and payments are not inferred.",
  },
  {
    id: "brands",
    label: "Brands",
    group: "Marketplace",
    icon: "briefcase",
    permission: "brands.read",
    description: "Brand and account directories with supported account history.",
  },
  {
    id: "agencies",
    label: "Agency Management",
    group: "Marketplace",
    icon: "users",
    permission: "agencies.read",
    description: "Real agency profiles, teams, verification, relationships, activity and settings through mediated Preview RPCs; no CRM contact is relabelled as an agency.",
  },
  {
    id: "users",
    label: "Users",
    group: "People & moderation",
    icon: "user",
    permission: "users.read",
    description: "Account directories, verification state and supported session-revocation workflows.",
  },
  {
    id: "reports",
    label: "Reports & Moderation",
    group: "People & moderation",
    icon: "shield",
    permission: "moderation.read",
    description: "Real reports, reporter evidence fields, moderation decisions and audit history.",
  },
  {
    id: "analytics",
    label: "Analytics",
    group: "Operations",
    icon: "overview",
    permission: "analytics.read",
    description: "Date-bounded aggregates calculated from marketplace records, with supported CSV export.",
  },
  {
    id: "admins",
    label: "Admin & Roles",
    group: "Operations",
    icon: "lock",
    permission: "admins.read",
    description: "Administrator profiles, live role assignments and security-conscious role changes.",
  },
  {
    id: "security",
    label: "Security & MFA",
    group: "Operations",
    icon: "shield",
    permission: "security.read",
    description: "MFA assurance, registered sessions, security events and alerts without secret material.",
  },
  {
    id: "audit",
    label: "Audit Logs",
    group: "Operations",
    icon: "database",
    permission: "audit.read",
    description: "Protected, privacy-safe audit search, pagination and CSV export.",
  },
  {
    id: "notifications",
    label: "Notifications",
    group: "Operations",
    icon: "info",
    permission: "notifications.manage",
    description: "Actual in-app notification history. Delivery retries are shown only when a worker supports them.",
  },
  {
    id: "settings",
    label: "Settings",
    group: "Operations",
    icon: "filter",
    permission: "site_config.read",
    description: "Validated campaign-expiry settings backed by the platform settings table.",
  },
  {
    id: "health",
    label: "System Health",
    group: "Operations",
    icon: "database",
    permission: "dashboard.view",
    description: "Real database, schema, pool and Supabase service probes with sanitized failures.",
  },
] as const;

export type AdminModuleId = (typeof ADMIN_MODULE_DEFINITIONS)[number]["id"];
export type AdminModuleDefinition = (typeof ADMIN_MODULE_DEFINITIONS)[number];

/** Review decisions use a dedicated operation endpoint, not a navigation module. */
export type AdminRouteModuleId = AdminModuleId | "review";

export function isAdminRouteModuleId(value: string): value is AdminRouteModuleId {
  return value === "review" || isAdminModuleId(value);
}

export const ADMIN_MODULE_BY_ID = Object.fromEntries(
  ADMIN_MODULE_DEFINITIONS.map((definition) => [definition.id, definition]),
) as Record<AdminModuleId, AdminModuleDefinition>;

export function isAdminModuleId(value: string): value is AdminModuleId {
  return Object.prototype.hasOwnProperty.call(ADMIN_MODULE_BY_ID, value);
}

export function adminModuleDefinition(id: AdminModuleId): AdminModuleDefinition {
  return ADMIN_MODULE_BY_ID[id];
}

/** Modules whose marketplace data comes from the existing review RPCs. */
export const MARKETPLACE_RPC_MODULES: readonly AdminModuleId[] = ["creators", "campaigns"] as const;

/** Modules backed by the app's Drizzle/PostgreSQL schema. */
export const APP_DATABASE_MODULES: readonly AdminModuleId[] = [
  "collaborations",
  "brands",
  "users",
  "reports",
  "analytics",
  "notifications",
  "settings",
] as const;
