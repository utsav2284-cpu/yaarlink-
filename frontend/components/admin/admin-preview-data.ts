export const ADMIN_MODULE_IDS = [
  "overview",
  "creators",
  "campaigns",
  "deals",
  "brands",
  "agency",
  "users",
  "reports",
  "analytics",
  "roles",
  "security",
  "audit",
  "notifications",
  "settings",
  "health",
] as const;

export type AdminModuleId = (typeof ADMIN_MODULE_IDS)[number];

export type AdminModuleDefinition = {
  id: AdminModuleId;
  label: string;
  group: "Workspace" | "Marketplace" | "Operations" | "Administration";
  description: string;
};

export const ADMIN_MODULES: AdminModuleDefinition[] = [
  { id: "overview", label: "Overview", group: "Workspace", description: "A synthetic operational snapshot of the marketplace and agency workspace." },
  { id: "creators", label: "Creators", group: "Marketplace", description: "Review synthetic creator profiles, audience bands, verification and review queues." },
  { id: "campaigns", label: "Campaigns", group: "Marketplace", description: "Inspect campaign objectives, budgets, brands and lifecycle stages." },
  { id: "deals", label: "Collaborations & Deals", group: "Marketplace", description: "Follow the demonstration collaboration pipeline from application to completion." },
  { id: "brands", label: "Brands", group: "Marketplace", description: "Review synthetic brand profiles, categories, locations and campaign activity." },
  { id: "agency", label: "Agency Management", group: "Operations", description: "Prepare the future agency operations model with clients, projects and delivery ownership." },
  { id: "users", label: "Users", group: "Operations", description: "Browse synthetic creator, brand and administrator accounts and activity." },
  { id: "reports", label: "Reports & Moderation", group: "Operations", description: "Inspect a synthetic report queue without performing real moderation actions." },
  { id: "analytics", label: "Analytics", group: "Operations", description: "Explore synthetic marketplace, growth, campaign and agency trends." },
  { id: "roles", label: "Admin & Roles", group: "Administration", description: "Compare the proposed role structure and permission model without changing access." },
  { id: "security", label: "Security & MFA", group: "Administration", description: "Review a proposed security interface; no live security configuration is verified here." },
  { id: "audit", label: "Audit Logs", group: "Administration", description: "Search a synthetic activity timeline with event and target details." },
  { id: "notifications", label: "Notifications", group: "Administration", description: "Preview notification categories, delivery history and local preference controls." },
  { id: "settings", label: "Settings", group: "Administration", description: "Explore organised platform settings without saving real configuration." },
  { id: "health", label: "System Health", group: "Administration", description: "Review clearly simulated application, service and background-job indicators." },
];

export const MODULE_GROUPS = ["Workspace", "Marketplace", "Operations", "Administration"] as const;

export type Creator = {
  id: string;
  name: string;
  handle: string;
  niche: string;
  category: string;
  audience: string;
  followers: string;
  status: string;
  verified: boolean;
  location: string;
  joined: string;
  lastActive: string;
  bio: string;
};

export const CREATORS: Creator[] = [
  { id: "cr-01", name: "Aarav Demo", handle: "@aarav.demo", niche: "Comedy", category: "Entertainment", audience: "100k–500k", followers: "248K", status: "active", verified: true, location: "Bengaluru, IN", joined: "08 Jan 2026", lastActive: "12 Dec 2026", bio: "Synthetic short-form comedy creator focused on everyday workplace sketches." },
  { id: "cr-02", name: "Meera Studio", handle: "@meera.studio", niche: "Beauty", category: "Lifestyle", audience: "500k–1M", followers: "720K", status: "active", verified: true, location: "Mumbai, IN", joined: "19 Feb 2026", lastActive: "11 Dec 2026", bio: "Synthetic beauty and everyday routines creator with a lifestyle audience." },
  { id: "cr-03", name: "Kabir Travels", handle: "@kabir.travels", niche: "Travel", category: "Travel", audience: "50k–100k", followers: "86K", status: "review", verified: false, location: "Jaipur, IN", joined: "03 Mar 2026", lastActive: "10 Dec 2026", bio: "Synthetic travel creator documenting accessible weekends across India." },
  { id: "cr-04", name: "Sana Cooks", handle: "@sana.cooks", niche: "Food", category: "Food", audience: "1M+", followers: "1.4M", status: "active", verified: true, location: "Delhi, IN", joined: "14 Dec 2025", lastActive: "12 Dec 2026", bio: "Synthetic home-cooking creator sharing simple recipes and family meals." },
  { id: "cr-05", name: "Riya Frames", handle: "@riya.frames", niche: "Photography", category: "Creative", audience: "100k–500k", followers: "315K", status: "active", verified: false, location: "Pune, IN", joined: "22 Apr 2026", lastActive: "09 Dec 2026", bio: "Synthetic photography creator with a focus on portraits and local stories." },
  { id: "cr-06", name: "Dev Fitness", handle: "@dev.fitness", niche: "Fitness", category: "Wellness", audience: "50k–100k", followers: "74K", status: "flagged", verified: false, location: "Gaya, IN", joined: "11 May 2026", lastActive: "08 Dec 2026", bio: "Synthetic fitness creator sharing beginner routines and wellbeing habits." },
  { id: "cr-07", name: "Nila Makes", handle: "@nila.makes", niche: "Crafts", category: "Creative", audience: "10k–50k", followers: "32K", status: "review", verified: false, location: "Kolkata, IN", joined: "27 Jun 2026", lastActive: "07 Dec 2026", bio: "Synthetic handmade crafts creator documenting small-batch studio work." },
  { id: "cr-08", name: "Arjun Outdoors", handle: "@arjun.outdoors", niche: "Outdoors", category: "Travel", audience: "500k–1M", followers: "610K", status: "active", verified: true, location: "Dehradun, IN", joined: "16 Aug 2026", lastActive: "06 Dec 2026", bio: "Synthetic outdoors creator highlighting trails, camping and local guides." },
];

export type Campaign = {
  id: string;
  title: string;
  brand: string;
  objective: string;
  budget: string;
  lifecycle: string;
  review: string;
  start: string;
  end: string;
  creators: number;
};

export const CAMPAIGNS: Campaign[] = [
  { id: "cp-01", title: "Launch Week", brand: "Acme Glow Demo", objective: "Product awareness and sample discovery", budget: "₹1.8L", lifecycle: "live", review: "approved", start: "01 Dec 2026", end: "15 Dec 2026", creators: 6 },
  { id: "cp-02", title: "Festive Kitchen Push", brand: "Northwind Snacks Demo", objective: "Recipe-led engagement and store visits", budget: "₹4.2L", lifecycle: "review", review: "pending", start: "18 Dec 2026", end: "31 Dec 2026", creators: 4 },
  { id: "cp-03", title: "Everyday Fitness", brand: "Orbit Fitness Demo", objective: "Beginner routine signups", budget: "₹2.5L", lifecycle: "draft", review: "pending", start: "04 Jan 2027", end: "18 Jan 2027", creators: 0 },
  { id: "cp-04", title: "Weekend Trails", brand: "Terra Travel Demo", objective: "Guide bookings and travel inspiration", budget: "₹3.1L", lifecycle: "live", review: "approved", start: "28 Nov 2026", end: "20 Dec 2026", creators: 3 },
  { id: "cp-05", title: "Studio Stories", brand: "Paper & Pine Demo", objective: "Craft process and product consideration", budget: "₹1.2L", lifecycle: "completed", review: "approved", start: "10 Oct 2026", end: "30 Oct 2026", creators: 5 },
  { id: "cp-06", title: "City Portraits", brand: "Lumen Camera Demo", objective: "Portfolio discovery and portrait sessions", budget: "₹2.0L", lifecycle: "review", review: "pending", start: "22 Dec 2026", end: "05 Jan 2027", creators: 2 },
];

export const DEAL_STAGES = ["Application", "Shortlist", "Negotiation", "Agreement", "Content Creation", "Review", "Completion"] as const;

export type Deal = {
  id: string;
  creator: string;
  brand: string;
  campaign: string;
  stage: string;
  fee: string;
  deliverables: string;
  content: string;
  approval: string;
  updated: string;
};

export const DEALS: Deal[] = [
  { id: "dl-01", creator: "Aarav Demo", brand: "Acme Glow Demo", campaign: "Launch Week", stage: "Content Creation", fee: "₹45,000 agreed", deliverables: "2 reels · 1 story set", content: "submitted", approval: "in review", updated: "12 Dec 2026" },
  { id: "dl-02", creator: "Sana Cooks", brand: "Northwind Snacks Demo", campaign: "Festive Kitchen Push", stage: "Negotiation", fee: "₹60,000 proposed", deliverables: "3 recipe videos", content: "not started", approval: "pending", updated: "11 Dec 2026" },
  { id: "dl-03", creator: "Meera Studio", brand: "Acme Glow Demo", campaign: "Launch Week", stage: "Review", fee: "₹52,000 agreed", deliverables: "1 reel · 2 carousels", content: "submitted", approval: "changes requested", updated: "10 Dec 2026" },
  { id: "dl-04", creator: "Arjun Outdoors", brand: "Terra Travel Demo", campaign: "Weekend Trails", stage: "Agreement", fee: "₹38,000 agreed", deliverables: "2 travel stories", content: "not started", approval: "agreed", updated: "09 Dec 2026" },
  { id: "dl-05", creator: "Riya Frames", brand: "Lumen Camera Demo", campaign: "City Portraits", stage: "Shortlist", fee: "₹30,000 proposed", deliverables: "Portrait carousel", content: "not started", approval: "pending", updated: "08 Dec 2026" },
  { id: "dl-06", creator: "Nila Makes", brand: "Paper & Pine Demo", campaign: "Studio Stories", stage: "Completion", fee: "₹28,000 agreed", deliverables: "1 reel · 1 carousel", content: "approved", approval: "completed", updated: "30 Oct 2026" },
];

export type Brand = {
  id: string;
  name: string;
  category: string;
  location: string;
  verified: boolean;
  campaigns: number;
  status: string;
  joined: string;
  contact: string;
  description: string;
};

export const BRANDS: Brand[] = [
  { id: "br-01", name: "Acme Glow Demo", category: "Beauty & personal care", location: "Mumbai, IN", verified: true, campaigns: 2, status: "active", joined: "12 Jan 2026", contact: "hello@acme-glow.example", description: "Synthetic beauty brand demo used to illustrate campaign and creator operations." },
  { id: "br-02", name: "Northwind Snacks Demo", category: "Food & beverage", location: "Delhi, IN", verified: true, campaigns: 1, status: "active", joined: "28 Feb 2026", contact: "team@northwind.example", description: "Synthetic snack brand demo focused on festive recipe campaigns." },
  { id: "br-03", name: "Orbit Fitness Demo", category: "Fitness & wellbeing", location: "Bengaluru, IN", verified: false, campaigns: 1, status: "review", joined: "09 Apr 2026", contact: "hello@orbit-fitness.example", description: "Synthetic fitness brand demo with a pending profile review." },
  { id: "br-04", name: "Terra Travel Demo", category: "Travel & experiences", location: "Jaipur, IN", verified: true, campaigns: 1, status: "active", joined: "17 May 2026", contact: "studio@terra-travel.example", description: "Synthetic travel experiences brand demo for weekend guide campaigns." },
  { id: "br-05", name: "Paper & Pine Demo", category: "Home & crafts", location: "Kolkata, IN", verified: false, campaigns: 1, status: "active", joined: "03 Jul 2026", contact: "hello@paper-pine.example", description: "Synthetic home crafts brand demo documenting small-batch studio stories." },
  { id: "br-06", name: "Lumen Camera Demo", category: "Electronics", location: "Pune, IN", verified: true, campaigns: 1, status: "active", joined: "21 Aug 2026", contact: "team@lumen-camera.example", description: "Synthetic camera brand demo for portrait and portfolio campaigns." },
];

export type AgencyClient = {
  id: string;
  name: string;
  category: string;
  services: string;
  owner: string;
  onboarding: string;
  status: string;
  projects: number;
};

export const AGENCY_CLIENTS: AgencyClient[] = [
  { id: "ag-01", name: "Acme Glow Demo", category: "Beauty & personal care", services: "Creator sourcing · Campaign ops", owner: "Meera (demo)", onboarding: "onboarded", status: "active", projects: 3 },
  { id: "ag-02", name: "Northwind Snacks Demo", category: "Food & beverage", services: "Content production · Reporting", owner: "Dev (demo)", onboarding: "onboarded", status: "active", projects: 2 },
  { id: "ag-03", name: "Terra Travel Demo", category: "Travel & experiences", services: "Campaign strategy · Creator matching", owner: "Nila (demo)", onboarding: "in progress", status: "active", projects: 1 },
  { id: "ag-04", name: "Orbit Fitness Demo", category: "Fitness & wellbeing", services: "Creator onboarding · Community", owner: "Aarav (demo)", onboarding: "not started", status: "prospect", projects: 0 },
  { id: "ag-05", name: "Lumen Camera Demo", category: "Electronics", services: "Content production · Reporting", owner: "Meera (demo)", onboarding: "in progress", status: "active", projects: 1 },
];

export type AgencyProject = {
  id: string;
  name: string;
  client: string;
  health: string;
  milestone: string;
  due: string;
  delivery: string;
  team: string;
};

export const AGENCY_PROJECTS: AgencyProject[] = [
  { id: "agp-01", name: "Launch Week execution", client: "Acme Glow Demo", health: "on track", milestone: "Content review", due: "15 Dec 2026", delivery: "72%", team: "Meera · Dev · Nila (demo)" },
  { id: "agp-02", name: "Festive recipe series", client: "Northwind Snacks Demo", health: "at risk", milestone: "Creator briefs", due: "18 Dec 2026", delivery: "48%", team: "Dev · Sana (demo)" },
  { id: "agp-03", name: "Weekend guide activation", client: "Terra Travel Demo", health: "on track", milestone: "Agreement", due: "20 Dec 2026", delivery: "61%", team: "Nila · Arjun (demo)" },
  { id: "agp-04", name: "Portrait campaign production", client: "Lumen Camera Demo", health: "on track", milestone: "Shortlist", due: "05 Jan 2027", delivery: "34%", team: "Meera · Riya (demo)" },
];

export type DemoUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  registered: string;
  lastActive: string;
  location: string;
};

export const USERS: DemoUser[] = [
  { id: "us-01", name: "Aarav Demo", email: "aarav.demo@example.com", role: "Creator", status: "active", registered: "08 Jan 2026", lastActive: "12 Dec 2026", location: "Bengaluru, IN" },
  { id: "us-02", name: "Acme Glow Demo", email: "hello@acme-glow.example", role: "Brand", status: "active", registered: "12 Jan 2026", lastActive: "11 Dec 2026", location: "Mumbai, IN" },
  { id: "us-03", name: "Meera Demo", email: "meera.demo@example.com", role: "Admin", status: "active", registered: "02 Feb 2026", lastActive: "12 Dec 2026", location: "Mumbai, IN" },
  { id: "us-04", name: "Kabir Demo", email: "kabir.demo@example.com", role: "Creator", status: "review", registered: "03 Mar 2026", lastActive: "10 Dec 2026", location: "Jaipur, IN" },
  { id: "us-05", name: "Northwind Demo", email: "team@northwind.example", role: "Brand", status: "active", registered: "28 Feb 2026", lastActive: "09 Dec 2026", location: "Delhi, IN" },
  { id: "us-06", name: "Dev Demo", email: "dev.demo@example.com", role: "Moderator", status: "active", registered: "16 Apr 2026", lastActive: "08 Dec 2026", location: "Gaya, IN" },
  { id: "us-07", name: "Sana Demo", email: "sana.demo@example.com", role: "Creator", status: "suspended", registered: "14 Dec 2025", lastActive: "01 Dec 2026", location: "Delhi, IN" },
];

export type ReportCase = {
  id: string;
  caseId: string;
  category: string;
  reporter: string;
  reportedAccount: string;
  priority: string;
  status: string;
  created: string;
  summary: string;
  history: string[];
};

export const REPORTS: ReportCase[] = [
  { id: "rp-01", caseId: "CASE-DEMO-018", category: "Content concern", reporter: "Demo reporter", reportedAccount: "Kabir Travels", priority: "high", status: "open", created: "12 Dec 2026 · 10:24", summary: "Synthetic report about a potentially misleading campaign statement. No moderation decision has been made.", history: ["Report received · 10:24", "Awaiting moderator review · 10:31"] },
  { id: "rp-02", caseId: "CASE-DEMO-017", category: "Account integrity", reporter: "Demo brand", reportedAccount: "Dev Fitness", priority: "medium", status: "in review", created: "11 Dec 2026 · 16:08", summary: "Synthetic account-integrity case awaiting evidence review.", history: ["Report received · 16:08", "Evidence requested · 16:20"] },
  { id: "rp-03", caseId: "CASE-DEMO-016", category: "Spam", reporter: "Demo creator", reportedAccount: "Example Account", priority: "low", status: "resolved", created: "08 Dec 2026 · 09:12", summary: "Synthetic resolved spam example retained to demonstrate review history.", history: ["Report received · 09:12", "Reviewed · 11:40", "Resolution recorded in demo · 11:42"] },
  { id: "rp-04", caseId: "CASE-DEMO-015", category: "Content concern", reporter: "Demo reporter", reportedAccount: "Nila Makes", priority: "medium", status: "open", created: "07 Dec 2026 · 13:45", summary: "Synthetic content concern with no action taken in this preview.", history: ["Report received · 13:45"] },
  { id: "rp-05", caseId: "CASE-DEMO-014", category: "Account integrity", reporter: "Demo brand", reportedAccount: "Example Brand", priority: "low", status: "closed", created: "02 Dec 2026 · 11:00", summary: "Synthetic closed case used to demonstrate a historical review layout.", history: ["Report received · 11:00", "Reviewed · 14:10", "Closed in demo · 14:15"] },
];

export type AuditEvent = {
  id: string;
  timestamp: string;
  admin: string;
  category: string;
  event: string;
  target: string;
  status: string;
};

export const AUDIT_EVENTS: AuditEvent[] = [
  { id: "au-01", timestamp: "12 Dec 2026 · 11:42", admin: "Meera Demo", category: "Moderation", event: "Demo resolution recorded", target: "CASE-DEMO-016", status: "synthetic" },
  { id: "au-02", timestamp: "12 Dec 2026 · 10:31", admin: "Dev Demo", category: "Review", event: "Queue item opened", target: "CASE-DEMO-018", status: "synthetic" },
  { id: "au-03", timestamp: "11 Dec 2026 · 16:20", admin: "Meera Demo", category: "Security", event: "Session details viewed", target: "DEMO-SESSION-02", status: "synthetic" },
  { id: "au-04", timestamp: "11 Dec 2026 · 14:05", admin: "Dev Demo", category: "Campaign", event: "Campaign draft viewed", target: "CP-03 · Everyday Fitness", status: "synthetic" },
  { id: "au-05", timestamp: "10 Dec 2026 · 09:18", admin: "Meera Demo", category: "Agency", event: "Project health viewed", target: "AGP-02 · Festive recipe series", status: "synthetic" },
  { id: "au-06", timestamp: "09 Dec 2026 · 15:32", admin: "Dev Demo", category: "User", event: "Account activity viewed", target: "US-04 · Kabir Demo", status: "synthetic" },
  { id: "au-07", timestamp: "08 Dec 2026 · 12:00", admin: "Meera Demo", category: "Settings", event: "Demo preferences opened", target: "NOTIFICATION-PREFS", status: "synthetic" },
  { id: "au-08", timestamp: "07 Dec 2026 · 08:45", admin: "System Demo", category: "System", event: "Synthetic health snapshot", target: "ADMIN-PREVIEW", status: "synthetic" },
];

export type NotificationItem = {
  id: string;
  title: string;
  category: string;
  recipient: string;
  status: string;
  created: string;
  delivery: string;
};

export const NOTIFICATIONS: NotificationItem[] = [
  { id: "nt-01", title: "Synthetic campaign review reminder", category: "Operations", recipient: "Demo operations inbox", status: "queued", created: "12 Dec 2026 · 10:30", delivery: "Not sent" },
  { id: "nt-02", title: "Synthetic creator application update", category: "Marketplace", recipient: "Demo creator inbox", status: "delivered", created: "11 Dec 2026 · 15:20", delivery: "Demo delivery recorded" },
  { id: "nt-03", title: "Synthetic agency milestone check-in", category: "Agency", recipient: "Demo agency team", status: "queued", created: "10 Dec 2026 · 09:00", delivery: "Not sent" },
  { id: "nt-04", title: "Synthetic weekly digest", category: "Reporting", recipient: "Demo admin inbox", status: "delivered", created: "08 Dec 2026 · 08:00", delivery: "Demo delivery recorded" },
  { id: "nt-05", title: "Synthetic security login alert", category: "Security", recipient: "Demo security inbox", status: "failed", created: "06 Dec 2026 · 19:10", delivery: "Simulated delivery failure" },
];

export type RoleDefinition = {
  id: string;
  name: string;
  access: string;
  description: string;
  permissions: string[];
};

export const ROLES: RoleDefinition[] = [
  { id: "super-admin", name: "Super Admin", access: "Full management", description: "Proposed highest-level operations access, including role and configuration management.", permissions: ["Read all", "Manage campaigns", "Manage roles", "Manage settings"] },
  { id: "admin", name: "Admin", access: "Management", description: "Proposed day-to-day marketplace and agency management access.", permissions: ["Read all", "Manage campaigns", "Manage users", "View audit"] },
  { id: "moderator", name: "Moderator", access: "Review & moderate", description: "Proposed review queue and content moderation access.", permissions: ["Read reports", "Review content", "View users", "Read-only audit"] },
  { id: "support", name: "Support", access: "Assisted support", description: "Proposed account support access with limited operational visibility.", permissions: ["Read users", "View campaigns", "Support notes", "No role changes"] },
  { id: "auditor", name: "Auditor", access: "Read-only", description: "Proposed read-only access for reviewing activity and reports.", permissions: ["Read audit", "Read reports", "Read analytics", "No management"] },
];

export const PERMISSION_MATRIX = [
  { permission: "View marketplace records", roles: ["super-admin", "admin", "moderator", "support", "auditor"] },
  { permission: "Manage campaigns", roles: ["super-admin", "admin"] },
  { permission: "Manage user accounts", roles: ["super-admin", "admin"] },
  { permission: "Review moderation queue", roles: ["super-admin", "admin", "moderator"] },
  { permission: "Manage roles", roles: ["super-admin"] },
  { permission: "Manage platform settings", roles: ["super-admin"] },
  { permission: "Export audit activity", roles: ["super-admin", "admin", "auditor"] },
] as const;

export const SECURITY_SESSIONS = [
  { id: "DEMO-SESSION-01", device: "Demo laptop · Chrome", location: "Synthetic location", lastActive: "12 Dec 2026 · 11:30", status: "active example" },
  { id: "DEMO-SESSION-02", device: "Demo phone · Safari", location: "Synthetic location", lastActive: "11 Dec 2026 · 18:10", status: "example" },
  { id: "DEMO-SESSION-03", device: "Demo tablet · Firefox", location: "Synthetic location", lastActive: "08 Dec 2026 · 09:45", status: "example" },
];

export const HEALTH_SERVICES = [
  { name: "Application", status: "simulated healthy", detail: "Demo UI shell rendered locally", category: "Application" },
  { name: "Database", status: "simulated healthy", detail: "No database connection performed", category: "Data" },
  { name: "API", status: "simulated healthy", detail: "No API request performed", category: "Application" },
  { name: "Authentication", status: "not verified", detail: "Secure admin authentication is unchanged", category: "Security" },
  { name: "Email service", status: "simulated degraded", detail: "No email provider was contacted", category: "Communication" },
  { name: "Background jobs", status: "simulated healthy", detail: "No worker or queue was inspected", category: "Operations" },
] as const;
