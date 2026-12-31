export type AdminRow = Record<string, string | number | boolean | null>;
export type ReviewKind = "creator" | "campaign";
export type ReviewAction = "approve" | "reject";
export type AdminSection = "Overview" | "Creators" | "Campaigns";

/** Only modules backed by the existing authenticated marketplace RPCs are active. */
export const ADMIN_SECTIONS = ["Overview", "Creators", "Campaigns"] as const;
export const CREATOR_TABS = ["all", "pending", "approved", "rejected", "suspended", "incomplete"] as const;
export const CAMPAIGN_TABS = ["all", "pending", "open", "rejected", "paused", "closed", "expired"] as const;
export const QUEUE_ROW_LIMIT = 200;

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
  if (["approved", "open", "active", "verified"].includes(status)) return "green";
  if (["pending", "incomplete", "paused", "expired"].includes(status)) return "amber";
  if (["rejected", "suspended", "failed"].includes(status)) return "red";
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
  status: "Queue status",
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
};

export function formatRecordValue(key: string, value: AdminRow[string]): string {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (["followers", "budget"].includes(key) && typeof value === "number") return value.toLocaleString("en-IN");
  return String(value);
}

export function recordFields(row: AdminRow): { key: string; label: string; value: string }[] {
  return Object.entries(row).map(([key, value]) => ({
    key,
    label: fieldLabels[key] ?? key.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()),
    value: formatRecordValue(key, value),
  }));
}
