"use client";

import { useMemo, useState } from "react";

type ModuleKey =
  | "Overview"
  | "Creators"
  | "Campaigns"
  | "Collaborations & Deals"
  | "Agency Management"
  | "Brands"
  | "Users"
  | "Reports & moderation"
  | "Analytics"
  | "Admin & roles"
  | "Security & MFA"
  | "Audit logs"
  | "Notifications"
  | "Settings"
  | "System health";

type IconName =
  | "grid"
  | "users"
  | "megaphone"
  | "building"
  | "shield"
  | "chart"
  | "key"
  | "lock"
  | "file"
  | "bell"
  | "settings"
  | "activity"
  | "briefcase"
  | "handshake"
  | "search"
  | "menu"
  | "close"
  | "arrow"
  | "clock"
  | "check"
  | "alert"
  | "spark"
  | "external";

type Creator = {
  name: string;
  handle: string;
  niche: string;
  audience: string;
  status: "Active" | "Pending review" | "Flagged";
};

type Campaign = {
  title: string;
  brand: string;
  objective: string;
  budget: string;
  status: "Live" | "Draft" | "Review";
};

const creators: Creator[] = [
  { name: "Aarav Demo", handle: "@aarav.demo", niche: "Comedy", audience: "100k–500k", status: "Active" },
  { name: "Meera Studio", handle: "@meera.studio", niche: "Beauty", audience: "500k–1M", status: "Pending review" },
  { name: "Kabir Travels", handle: "@kabir.travels", niche: "Travel", audience: "50k–100k", status: "Flagged" },
  { name: "Sana Cooks", handle: "@sana.cooks", niche: "Food", audience: "1M+", status: "Active" },
];

const campaigns: Campaign[] = [
  { title: "Launch week stories", brand: "Acme Glow", objective: "Awareness", budget: "₹1–5L", status: "Live" },
  { title: "Festive creator push", brand: "Northwind Snacks", objective: "Sales", budget: "₹5–10L", status: "Review" },
  { title: "City culture series", brand: "Orbit Fitness", objective: "Community", budget: "₹50k–1L", status: "Draft" },
];

type Collaboration = {
  title: string;
  brand: string;
  creator: string;
  platform: string;
  fee: string;
  stage: "Applied" | "Shortlisted" | "Negotiation" | "In progress" | "Completed";
  nextStep: string;
  progress: number;
};

type AgencyClient = {
  name: string;
  category: string;
  location: string;
  service: string;
  owner: string;
  status: "Active" | "Onboarding" | "Prospect";
};

type AgencyProject = {
  name: string;
  client: string;
  service: string;
  owner: string;
  due: string;
  status: "On track" | "Needs attention" | "Planning";
};

const collaborations: Collaboration[] = [
  { title: "City launch creator package", brand: "Orbit Fitness", creator: "Kabir Travels", platform: "Instagram", fee: "₹18,000", stage: "Negotiation", nextStep: "Confirm deliverables and fee", progress: 45 },
  { title: "Festive food stories", brand: "Northwind Snacks", creator: "Sana Cooks", platform: "Instagram", fee: "₹12,500", stage: "In progress", nextStep: "Creator to submit story draft", progress: 72 },
  { title: "Glow product launch", brand: "Acme Glow", creator: "Meera Studio", platform: "YouTube", fee: "₹32,000", stage: "Shortlisted", nextStep: "Brand to review shortlist", progress: 28 },
  { title: "Weekend community reel", brand: "Orbit Fitness", creator: "Aarav Demo", platform: "Instagram", fee: "₹8,000", stage: "Applied", nextStep: "Review creator application", progress: 12 },
];

const agencyClients: AgencyClient[] = [
  { name: "Northwind Snacks", category: "Food & beverage", location: "Chandigarh", service: "Social media + creator campaigns", owner: "Demo account lead", status: "Active" },
  { name: "Orbit Fitness", category: "Fitness & wellness", location: "Pune", service: "Performance marketing", owner: "Demo growth lead", status: "Onboarding" },
  { name: "Acme Glow", category: "Beauty & personal care", location: "Delhi NCR", service: "Brand strategy + UGC", owner: "Demo account lead", status: "Prospect" },
];

const agencyProjects: AgencyProject[] = [
  { name: "Monthly content calendar", client: "Northwind Snacks", service: "Social media management", owner: "Content team", due: "Week 2", status: "On track" },
  { name: "Campaign tracking setup", client: "Orbit Fitness", service: "Performance marketing", owner: "Growth team", due: "Week 1", status: "Needs attention" },
  { name: "Creator shortlisting brief", client: "Acme Glow", service: "Influencer marketing", owner: "Partnerships team", due: "Planning", status: "Planning" },
];

const brands = [
  { name: "Acme Glow", category: "Beauty & personal care", location: "Delhi NCR", status: "Verified" },
  { name: "Northwind Snacks", category: "Food & beverage", location: "Chandigarh", status: "Review" },
  { name: "Orbit Fitness", category: "Fitness & wellness", location: "Pune", status: "Verified" },
];

const users = [
  { name: "Aarav Demo", email: "aarav.demo@example.test", role: "Creator", status: "Active" },
  { name: "Meera Studio", email: "meera.studio@example.test", role: "Creator", status: "Pending" },
  { name: "Acme Glow", email: "team@acme.example.test", role: "Brand", status: "Active" },
  { name: "Northwind Snacks", email: "hello@northwind.example.test", role: "Brand", status: "Review" },
];

const reports = [
  { title: "Profile information mismatch", target: "Kabir Travels", category: "Creator profile", priority: "Needs review" },
  { title: "Campaign brief concern", target: "Festive creator push", category: "Campaign", priority: "New" },
];

const navGroups: { label: string; items: { key: ModuleKey; icon: IconName }[] }[] = [
  { label: "Workspace", items: [{ key: "Overview", icon: "grid" }] },
  { label: "Marketplace", items: [{ key: "Creators", icon: "users" }, { key: "Campaigns", icon: "megaphone" }, { key: "Collaborations & Deals", icon: "handshake" }, { key: "Brands", icon: "building" }] },
  { label: "Agency operations", items: [{ key: "Agency Management", icon: "briefcase" }] },
  { label: "Trust & insight", items: [{ key: "Users", icon: "users" }, { key: "Reports & moderation", icon: "shield" }, { key: "Analytics", icon: "chart" }] },
  { label: "Administration", items: [{ key: "Admin & roles", icon: "key" }, { key: "Security & MFA", icon: "lock" }, { key: "Audit logs", icon: "file" }, { key: "Notifications", icon: "bell" }, { key: "Settings", icon: "settings" }, { key: "System health", icon: "activity" }] },
];

const moduleCopy: Record<ModuleKey, { eyebrow: string; title: string; description: string }> = {
  Overview: { eyebrow: "Your workspace", title: "Good work starts with a clear view.", description: "A calm control room for the people, campaigns and decisions that move YaarLink forward." },
  Creators: { eyebrow: "Marketplace", title: "Creator workspace", description: "Review creator profiles and keep the marketplace trustworthy." },
  Campaigns: { eyebrow: "Marketplace", title: "Campaign workspace", description: "Follow campaign readiness, review status and brand activity." },
  "Collaborations & Deals": { eyebrow: "Marketplace", title: "Collaborations & deals", description: "Track the journey from creator application and shortlist through negotiation, deliverables and completion." },
  "Agency Management": { eyebrow: "Agency operations", title: "Agency management", description: "Organise client accounts, service delivery, project ownership and the work moving across your agency." },
  Brands: { eyebrow: "Marketplace", title: "Brand workspace", description: "Keep business profiles organised and verification moving." },
  Users: { eyebrow: "Trust & insight", title: "People on YaarLink", description: "A unified place for account support and user visibility." },
  "Reports & moderation": { eyebrow: "Trust & insight", title: "Reports & moderation", description: "Triage concerns with context, consistency and an audit trail." },
  Analytics: { eyebrow: "Trust & insight", title: "Platform analytics", description: "Understand marketplace activity without mistaking sample data for live performance." },
  "Admin & roles": { eyebrow: "Administration", title: "Admin access & roles", description: "A clear view of responsibilities and least-privilege access." },
  "Security & MFA": { eyebrow: "Administration", title: "Security & MFA", description: "Keep privileged access, sessions and recovery controls visible." },
  "Audit logs": { eyebrow: "Administration", title: "Audit history", description: "A reliable record of important administrative activity." },
  Notifications: { eyebrow: "Administration", title: "Notifications", description: "See delivery status and operational messages in one place." },
  Settings: { eyebrow: "Administration", title: "Platform settings", description: "A controlled home for workspace preferences and platform configuration." },
  "System health": { eyebrow: "Administration", title: "System health", description: "Monitor the services that keep YaarLink available and safe." },
};

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths: Record<IconName, React.ReactNode> = {
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    users: <><path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" /><circle cx="10" cy="7.5" r="3.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 6.8M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35" /></>,
    megaphone: <><path d="m4 13 15 5V6L4 11v2Z" /><path d="m7 14 2 6h3l-2-5M19 9h2a2 2 0 0 1 0 4h-2" /></>,
    building: <><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8 8h2m4 0h2M8 12h2m4 0h2M8 16h2m4 0h2M11 20.5v-3h2v3" /></>,
    shield: <><path d="M12 3 20 6v5.5c0 4.7-3.2 7.8-8 9.5-4.8-1.7-8-4.8-8-9.5V6l8-3Z" /><path d="m8.5 12 2.2 2.2 4.8-4.8" /></>,
    chart: <><path d="M4 19.5V4.5M4 19.5h17" /><path d="m7 15 4-4 3 2 5-6" /><path d="M16 7h3v3" /></>,
    key: <><circle cx="8" cy="15.5" r="4.5" /><path d="m11.5 12 8-8 2.5 2.5-2 2-1.5-1.5-2 2 1.5 1.5-2.5 2.5" /></>,
    lock: <><rect x="4.5" y="10" width="15" height="10.5" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v2.5" /></>,
    file: <><path d="M7 3.5h7l4 4v13H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" /><path d="M14 3.5v4h4M8.5 12h7M8.5 16h7" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.1 1.9-1.7 2.9-2.2-.5-.2.1-1.6 1.1-.4 2.2h-3.4l-.4-2.2-1.8-1.1-2.2.5-1.7-2.9 1.1-1.9-.1-.2v-2l-1.1-1.9 1.7-2.9 2.2.5 1.8-1.1.4-2.2h3.4l.4 2.2 1.6 1.1.2-.1 2.2-.5 1.7 2.9-1.1 1.9.1.2v2Z" /></>,
    activity: <><path d="M3 12h4l2.2-6 4.1 12 2.2-6H21" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>,
    handshake: <><path d="m3 10 4-4 4 2 2-1 4 1 4 4-3 5-4-2-3 2-4-2-4-5Z" /><path d="m7 6 3-2 4 2M9 13l3 3m0-4 3 3m-1-5 3 3" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
    check: <><path d="m5 12.5 4.2 4.2L19 7" /></>,
    alert: <><path d="M12 3 22 20H2L12 3Z" /><path d="M12 9v4m0 3h.01" /></>,
    spark: <><path d="m12 3 1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
    external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

function StatusPill({ value }: { value: string }) {
  const tone = ["Active", "Live", "Verified"].includes(value)
    ? "bg-[#e8f2e8] text-[#245a38]"
    : ["Pending review", "Review", "Pending", "Needs review", "New", "Applied", "Shortlisted", "Negotiation", "Onboarding", "Needs attention"].includes(value)
      ? "bg-[#fff1d7] text-[#8b570c]"
      : value === "Flagged"
        ? "bg-[#fde8e3] text-[#a33b22]"
        : "bg-[#efede7] text-[#6f6862]";
  return <span className={"inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold " + tone}>{value}</span>;
}

function PageHeading({ section }: { section: ModuleKey }) {
  const copy = moduleCopy[section];
  return (
    <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.19em] text-[#a93618]">{copy.eyebrow}</p>
        <h1 className="font-display text-3xl font-semibold leading-tight tracking-[-0.035em] text-[#1c1917] sm:text-[38px]">{copy.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6862]">{copy.description}</p>
      </div>
      <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#e9ddc3] bg-white/70 px-3 py-2 text-xs font-semibold text-[#6f6862]">
        <span className="h-2 w-2 rounded-full bg-[#c7431f]" />
        Synthetic preview
      </span>
    </div>
  );
}

function StatCard({ label, value, note, icon, accent }: { label: string; value: string; note: string; icon: IconName; accent: string }) {
  return (
    <article className="rounded-[22px] border border-[#e9ddc3] bg-white p-5 shadow-[0_1px_0_rgba(28,25,23,0.03)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[#6f6862]">{label}</p>
          <p className="mt-3 font-display text-[36px] font-semibold leading-none tracking-[-0.04em] text-[#1c1917]">{value}</p>
          <p className="mt-3 text-xs text-[#8a8178]">{note}</p>
        </div>
        <span className={"grid h-10 w-10 place-items-center rounded-2xl " + accent}><Icon name={icon} size={19} /></span>
      </div>
    </article>
  );
}

function EmptyModule({ section }: { section: ModuleKey }) {
  const descriptions: Partial<Record<ModuleKey, string>> = {
    "Audit logs": "This screen is reserved for immutable admin activity history. Live audit data will be connected after the database verification phase.",
    Notifications: "Notification delivery, retries and provider status will be connected after the operational backend is ready. Nothing is sent from this preview.",
    Settings: "Platform settings will be wired to the protected settings API. This preview does not read or change Production configuration.",
    "System health": "Live database, API and job health are not queried here. The Preview database recovery work remains separate from this visual foundation.",
    "Admin & roles": "This is the proposed role and permission layout. Assignments and permission changes remain disabled until the protected RBAC workflow is connected.",
    "Security & MFA": "This is the proposed security overview. It does not inspect a real session or claim that MFA is currently configured.",
  };
  const description = descriptions[section] ?? "This module's navigation and page structure are in place. Live records and actions will be connected in a later verified phase.";
  return (
    <section className="rounded-[26px] border border-dashed border-[#d9c9a8] bg-white/70 px-6 py-14 text-center sm:px-12">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#fff1d7] text-[#8b570c]"><Icon name="spark" size={24} /></span>
      <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#a93618]">Foundation only</p>
      <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#1c1917]">{section}</h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6f6862]">{description}</p>
      <div className="mx-auto mt-7 inline-flex items-center gap-2 rounded-full border border-[#e9ddc3] bg-[#fffbf1] px-4 py-2 text-xs font-semibold text-[#6f6862]">
        <Icon name="lock" size={14} /> No live data or write actions in this preview
      </div>
    </section>
  );
}

export default function AdminPreviewWorkspace() {
  const [section, setSection] = useState<ModuleKey>("Overview");
  const [search, setSearch] = useState("");
  const [creatorStatus, setCreatorStatus] = useState("All statuses");
  const [mobileOpen, setMobileOpen] = useState(false);

  const filteredCreators = useMemo(() => creators.filter((creator) => {
    const matchesStatus = creatorStatus === "All statuses" || creator.status === creatorStatus;
    const haystack = [creator.name, creator.handle, creator.niche, creator.audience, creator.status].join(" ").toLowerCase();
    return matchesStatus && haystack.includes(search.trim().toLowerCase());
  }), [creatorStatus, search]);

  const filteredCampaigns = useMemo(() => campaigns.filter((campaign) => {
    const haystack = [campaign.title, campaign.brand, campaign.objective, campaign.status].join(" ").toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [search]);

  const filteredCollaborations = useMemo(() => collaborations.filter((deal) => {
    const haystack = [deal.title, deal.brand, deal.creator, deal.platform, deal.stage, deal.nextStep].join(" ").toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [search]);

  const filteredAgencyClients = useMemo(() => agencyClients.filter((client) => {
    const haystack = [client.name, client.category, client.location, client.service, client.owner, client.status].join(" ").toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [search]);

  const filteredAgencyProjects = useMemo(() => agencyProjects.filter((project) => {
    const haystack = [project.name, project.client, project.service, project.owner, project.status].join(" ").toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [search]);

  function navigate(next: ModuleKey) {
    setSection(next);
    setSearch("");
    setMobileOpen(false);
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-[#17452e] text-[#fffbf1]">
      <div className="border-b border-white/10 px-5 pb-5 pt-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#ffc53d] text-[#1c1917]">
            <span className="font-display text-xl font-bold">Y</span>
          </span>
          <div>
            <p className="font-display text-[21px] font-semibold leading-none tracking-[-0.03em]">YaarLink</p>
            <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.22em] text-[#d5e2d5]">Operations desk</p>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.07] px-3 py-2.5">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c6d7c8]">Workspace</p>
            <p className="mt-0.5 text-sm font-semibold text-white">YaarLink India</p>
          </div>
          <span className="rounded-full bg-[#ffc53d] px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-[#1c1917]">Demo</span>
        </div>
      </div>

      <nav aria-label="Admin preview navigation" className="sidebar-scroll flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[0.2em] text-[#b8cbb9]">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = section === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    aria-current={active ? "page" : undefined}
                    className={"group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] transition-colors " + (active ? "bg-[#fffbf1] font-bold text-[#17452e] shadow-sm" : "text-[#e0e9df] hover:bg-white/10 hover:text-white")}
                  >
                    <Icon name={item.icon} size={17} />
                    <span className="flex-1">{item.key}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-[#c7431f]" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="rounded-2xl bg-[#0f3321] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-white"><Icon name="shield" size={15} /> Safe preview mode</div>
          <p className="mt-1.5 text-[11px] leading-5 text-[#c6d7c8]">Sample records only. No Production connection and no write actions.</p>
        </div>
        <a href="/admin/login" className="mt-3 flex min-h-10 items-center justify-between rounded-xl px-3 text-xs font-semibold text-[#e0e9df] hover:bg-white/10">
          <span>Open secure admin</span><Icon name="external" size={14} />
        </a>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#fffbf1] text-[#1c1917]">
      <div className="min-h-screen lg:flex">
        <aside className="hidden w-[264px] shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:block">
          {sidebar}
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-[#1c1917]/55" />
            <aside className="relative h-full w-[min(86vw,300px)] shadow-2xl">{sidebar}</aside>
          </div>
        )}

        <div className="min-w-0 flex-1 lg:ml-[264px]">
          <header className="sticky top-0 z-30 border-b border-[#e9ddc3] bg-[#fffbf1]/95 backdrop-blur-xl">
            <div className="flex min-h-[76px] items-center gap-3 px-4 sm:px-6 lg:px-9">
              <button type="button" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#e9ddc3] bg-white text-[#17452e] lg:hidden">
                <Icon name="menu" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10px] font-bold uppercase tracking-[0.17em] text-[#8a8178]">YaarLink / Admin preview</p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#1c1917]">{section}</p>
              </div>
              <label className="relative hidden w-full max-w-[260px] lg:block">
                <span className="sr-only">Search this module</span>
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8a8178]"><Icon name="search" size={16} /></span>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this module" className="h-10 w-full rounded-xl border border-[#e9ddc3] bg-white pl-9 pr-3 text-xs outline-none placeholder:text-[#9a9187] focus:border-[#17452e]" />
              </label>
              <span className="hidden items-center gap-2 rounded-full border border-[#e9ddc3] bg-white px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-[#6f6862] sm:inline-flex">
                <span className="h-2 w-2 rounded-full bg-[#c7431f]" /> Preview
              </span>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#ffc53d] text-[11px] font-extrabold text-[#1c1917]" aria-label="YaarLink demo account">YL</span>
            </div>
            <div className="border-t border-[#e9ddc3] bg-[#fff4de] px-4 py-2 text-center text-[10px] font-semibold tracking-wide text-[#76501c]">
              SYNTHETIC DATA ONLY · This visual preview is not connected to Production or live marketplace records.
            </div>
          </header>

          <div className="mx-auto max-w-[1480px] px-4 py-7 sm:px-6 sm:py-9 lg:px-9 lg:py-10">
            <PageHeading section={section} />

            {section === "Overview" && (
              <>
                <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Creator profiles" value={String(creators.length)} note="Sample records in this prototype" icon="users" accent="bg-[#edf3e9] text-[#17452e]" />
                  <StatCard label="Campaigns" value={String(campaigns.length)} note="Sample records in this prototype" icon="megaphone" accent="bg-[#fff1d7] text-[#8b570c]" />
                  <StatCard label="Brand profiles" value={String(brands.length)} note="Sample records in this prototype" icon="building" accent="bg-[#fde8e3] text-[#a33b22]" />
                  <StatCard label="Open reports" value={String(reports.length)} note="Sample moderation queue" icon="shield" accent="bg-[#eeeafa] text-[#5b4a8c]" />
                </div>

                <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
                  <section className="rounded-[26px] border border-[#e9ddc3] bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[#a93618]">Marketplace pulse</p>
                        <h2 className="mt-1 font-display text-xl font-semibold tracking-tight">A week in the workspace</h2>
                      </div>
                      <span className="rounded-full bg-[#f7f2e7] px-3 py-1.5 text-[10px] font-semibold text-[#6f6862]">Illustrative sample</span>
                    </div>
                    <div className="mt-8 grid h-[190px] grid-cols-7 items-end gap-3 border-b border-[#e9ddc3] pb-3">
                      {[32, 51, 42, 73, 58, 88, 64].map((height, index) => (
                        <div key={index} className="flex h-full flex-col items-center justify-end gap-2">
                          <div className="w-full max-w-12 rounded-t-xl bg-[#dfe9dc] transition-colors hover:bg-[#17452e]" style={{ height: height + "%" }} />
                          <span className="text-[10px] font-medium text-[#8a8178]">{["M", "T", "W", "T", "F", "S", "S"][index]}</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-4 text-xs leading-5 text-[#8a8178]">The chart is a visual placeholder using synthetic values. No production analytics are queried.</p>
                  </section>

                  <section className="rounded-[26px] border border-[#e9ddc3] bg-[#17452e] p-5 text-[#fffbf1] sm:p-6">
                    <p className="text-[10px] font-bold uppercase tracking-[0.17em] text-[#d0dfcf]">Suggested focus</p>
                    <h2 className="mt-2 font-display text-2xl font-semibold leading-tight">Keep the marketplace moving.</h2>
                    <p className="mt-2 text-sm leading-6 text-[#d0dfcf]">Use the sample queues to explore the review experience. Real actions stay in the secure admin surface.</p>
                    <div className="mt-6 space-y-3">
                      <button type="button" onClick={() => navigate("Creators")} className="flex min-h-12 w-full items-center justify-between rounded-xl bg-[#fffbf1] px-4 text-left text-sm font-bold text-[#17452e]">
                        <span>Explore creator reviews</span><Icon name="arrow" size={16} />
                      </button>
                      <button type="button" onClick={() => navigate("Campaigns")} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-white/25 px-4 text-left text-sm font-semibold text-white hover:bg-white/10">
                        <span>View campaign pipeline</span><Icon name="arrow" size={16} />
                      </button>
                    </div>
                  </section>
                </div>

                <div className="mt-5 grid gap-5 xl:grid-cols-2">
                  <section className="rounded-[26px] border border-[#e9ddc3] bg-white p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-display text-xl font-semibold">Creator review queue</h2>
                      <button type="button" onClick={() => navigate("Creators")} className="text-xs font-bold text-[#a93618] hover:underline">View all</button>
                    </div>
                    <div className="mt-4 divide-y divide-[#f0e8d8]">
                      {creators.slice(0, 3).map((creator) => (
                        <div key={creator.handle} className="flex items-center gap-3 py-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f2eadb] text-xs font-bold text-[#17452e]">{creator.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{creator.name}</p>
                            <p className="truncate text-xs text-[#8a8178]">{creator.handle} · {creator.niche}</p>
                          </div>
                          <StatusPill value={creator.status} />
                        </div>
                      ))}
                    </div>
                  </section>
                  <section className="rounded-[26px] border border-[#e9ddc3] bg-white p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="font-display text-xl font-semibold">Campaign pipeline</h2>
                      <button type="button" onClick={() => navigate("Campaigns")} className="text-xs font-bold text-[#a93618] hover:underline">View all</button>
                    </div>
                    <div className="mt-4 divide-y divide-[#f0e8d8]">
                      {campaigns.map((campaign) => (
                        <div key={campaign.title} className="flex flex-wrap items-center gap-3 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{campaign.title}</p>
                            <p className="truncate text-xs text-[#8a8178]">{campaign.brand} · {campaign.objective}</p>
                          </div>
                          <StatusPill value={campaign.status} />
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </>
            )}

            {section === "Creators" && (
              <section className="overflow-hidden rounded-[26px] border border-[#e9ddc3] bg-white">
                <div className="flex flex-col gap-3 border-b border-[#f0e8d8] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                  <div><h2 className="font-display text-xl font-semibold">Creator directory</h2><p className="mt-1 text-xs text-[#8a8178]">{filteredCreators.length} sample profiles shown</p></div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input aria-label="Search creator profiles" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search names, handles or niche" className="h-10 min-w-0 rounded-xl border border-[#e9ddc3] px-3 text-xs outline-none focus:border-[#17452e] sm:w-64" />
                    <select aria-label="Filter creators by status" value={creatorStatus} onChange={(event) => setCreatorStatus(event.target.value)} className="h-10 rounded-xl border border-[#e9ddc3] bg-white px-3 text-xs outline-none focus:border-[#17452e]">
                      {["All statuses", "Active", "Pending review", "Flagged"].map((value) => <option key={value}>{value}</option>)}
                    </select>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left">
                    <thead className="bg-[#faf6ec] text-[10px] font-bold uppercase tracking-[0.13em] text-[#8a8178]">
                      <tr><th className="px-6 py-4">Creator</th><th className="px-4 py-4">Category</th><th className="px-4 py-4">Audience</th><th className="px-4 py-4">Status</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#f0e8d8] text-sm">
                      {filteredCreators.map((creator) => (
                        <tr key={creator.handle} className="hover:bg-[#fffbf5]">
                          <td className="px-6 py-4"><p className="font-semibold">{creator.name}</p><p className="mt-1 text-xs text-[#8a8178]">{creator.handle}</p></td>
                          <td className="px-4 py-4 text-[#6f6862]">{creator.niche}</td>
                          <td className="px-4 py-4 text-[#6f6862]">{creator.audience}</td>
                          <td className="px-4 py-4"><StatusPill value={creator.status} /></td>
                        </tr>
                      ))}
                      {filteredCreators.length === 0 && <tr><td colSpan={4} className="px-6 py-12 text-center text-sm text-[#8a8178]">No sample profiles match these filters.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {section === "Campaigns" && (
              <section className="overflow-hidden rounded-[26px] border border-[#e9ddc3] bg-white">
                <div className="border-b border-[#f0e8d8] p-5 sm:p-6"><h2 className="font-display text-xl font-semibold">Campaign pipeline</h2><p className="mt-1 text-xs text-[#8a8178]">Sample campaigns only · {filteredCampaigns.length} shown</p><input aria-label="Search campaigns" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search campaign, brand or objective" className="mt-4 h-10 w-full max-w-sm rounded-xl border border-[#e9ddc3] px-3 text-xs outline-none focus:border-[#17452e]" /></div>
                <div className="divide-y divide-[#f0e8d8]">
                  {filteredCampaigns.map((campaign) => (
                    <div key={campaign.title} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#fff1d7] text-[#8b570c]"><Icon name="megaphone" size={19} /></div>
                      <div className="min-w-0 flex-1"><p className="font-semibold">{campaign.title}</p><p className="mt-1 text-xs text-[#8a8178]">{campaign.brand} · {campaign.objective} · {campaign.budget}</p></div>
                      <StatusPill value={campaign.status} />
                    </div>
                  ))}
                  {filteredCampaigns.length === 0 && <p className="px-6 py-12 text-center text-sm text-[#8a8178]">No sample campaigns match your search.</p>}
                </div>
              </section>
            )}

            {section === "Collaborations & Deals" && (
              <>
                <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Sample deals" value={String(collaborations.length)} note="Illustrative collaboration records" icon="handshake" accent="bg-[#edf3e9] text-[#17452e]" />
                  <StatCard label="In progress" value={String(collaborations.filter((deal) => deal.stage === "In progress").length)} note="Creator delivery underway" icon="activity" accent="bg-[#fff1d7] text-[#8b570c]" />
                  <StatCard label="Awaiting decision" value={String(collaborations.filter((deal) => ["Applied", "Shortlisted", "Negotiation"].includes(deal.stage)).length)} note="Application, shortlist or fee discussion" icon="clock" accent="bg-[#fde8e3] text-[#a33b22]" />
                  <StatCard label="Completed" value={String(collaborations.filter((deal) => deal.stage === "Completed").length)} note="Sample completed collaborations" icon="check" accent="bg-[#eeeafa] text-[#5b4a8c]" />
                </div>
                <section className="overflow-hidden rounded-[26px] border border-[#e9ddc3] bg-white">
                  <div className="flex flex-col gap-2 border-b border-[#f0e8d8] p-5 sm:flex-row sm:items-end sm:justify-between sm:p-6">
                    <div><h2 className="font-display text-xl font-semibold">Collaboration pipeline</h2><p className="mt-1 text-xs text-[#8a8178]">Sample deals · {filteredCollaborations.length} shown · No messages or payments are sent</p></div>
                    <span className="w-fit rounded-full bg-[#fff1d7] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide text-[#8b570c]">Workflow preview</span>
                  </div>
                  <div className="grid gap-3 p-4 sm:p-5 xl:grid-cols-2">
                    {filteredCollaborations.map((deal) => (
                      <article key={deal.title} className="rounded-[22px] border border-[#eee5d5] bg-[#fffcf6] p-4 sm:p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0"><p className="font-semibold">{deal.title}</p><p className="mt-1 text-xs text-[#8a8178]">{deal.brand} × {deal.creator}</p></div>
                          <StatusPill value={deal.stage} />
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white p-3">
                          <div><p className="text-[10px] font-bold uppercase tracking-wide text-[#8a8178]">Platform</p><p className="mt-1 text-xs font-semibold">{deal.platform}</p></div>
                          <div><p className="text-[10px] font-bold uppercase tracking-wide text-[#8a8178]">Agreed / proposed fee</p><p className="mt-1 text-xs font-semibold">{deal.fee}</p></div>
                        </div>
                        <div className="mt-4">
                          <div className="mb-2 flex items-center justify-between text-[11px]"><span className="font-semibold text-[#6f6862]">Workflow progress</span><span className="font-bold text-[#17452e]">{deal.progress}%</span></div>
                          <div className="h-2 overflow-hidden rounded-full bg-[#eee8dc]"><div className="h-full rounded-full bg-[#17452e]" style={{ width: deal.progress + "%" }} /></div>
                        </div>
                        <p className="mt-4 border-t border-[#eee5d5] pt-3 text-xs leading-5 text-[#6f6862]"><span className="font-bold text-[#1c1917]">Next step:</span> {deal.nextStep}</p>
                      </article>
                    ))}
                    {filteredCollaborations.length === 0 && <p className="col-span-full px-4 py-12 text-center text-sm text-[#8a8178]">No sample deals match your search.</p>}
                  </div>
                </section>
                <p className="mt-4 rounded-xl bg-[#fff4de] p-4 text-xs leading-5 text-[#76501c]">This preview models the deal lifecycle only. The brand and creator still agree commercial terms directly; no escrow, payout, invoicing or payment processing is represented here.</p>
              </>
            )}

            {section === "Agency Management" && (
              <>
                <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Client accounts" value={String(agencyClients.length)} note="Synthetic agency accounts" icon="building" accent="bg-[#edf3e9] text-[#17452e]" />
                  <StatCard label="Active accounts" value={String(agencyClients.filter((client) => client.status === "Active").length)} note="Illustrative active clients" icon="check" accent="bg-[#fff1d7] text-[#8b570c]" />
                  <StatCard label="Projects shown" value={String(agencyProjects.length)} note="Sample delivery workstreams" icon="briefcase" accent="bg-[#fde8e3] text-[#a33b22]" />
                  <StatCard label="Needs attention" value={String(agencyProjects.filter((project) => project.status === "Needs attention").length)} note="Sample project health" icon="alert" accent="bg-[#eeeafa] text-[#5b4a8c]" />
                </div>
                <div className="grid gap-5 xl:grid-cols-[1.05fr_1.35fr]">
                  <section className="rounded-[26px] border border-[#e9ddc3] bg-white p-5 sm:p-6">
                    <div className="mb-4"><h2 className="font-display text-xl font-semibold">Client accounts</h2><p className="mt-1 text-xs text-[#8a8178]">Account ownership and service scope · {filteredAgencyClients.length} shown</p></div>
                    <div className="space-y-3">
                      {filteredAgencyClients.map((client) => (
                        <article key={client.name} className="rounded-2xl border border-[#eee5d5] p-4">
                          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{client.name}</p><p className="mt-1 text-xs text-[#8a8178]">{client.category} · {client.location}</p></div><StatusPill value={client.status} /></div>
                          <p className="mt-3 text-xs leading-5 text-[#6f6862]">{client.service}</p>
                          <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-[#8a8178]">Account owner · {client.owner}</p>
                        </article>
                      ))}
                      {filteredAgencyClients.length === 0 && <p className="py-10 text-center text-sm text-[#8a8178]">No sample accounts match your search.</p>}
                    </div>
                  </section>
                  <section className="rounded-[26px] border border-[#e9ddc3] bg-white p-5 sm:p-6">
                    <div className="mb-4"><h2 className="font-display text-xl font-semibold">Project delivery</h2><p className="mt-1 text-xs text-[#8a8178]">Service work, ownership and next milestone</p></div>
                    <div className="space-y-3">
                      {filteredAgencyProjects.map((project) => (
                        <article key={project.name} className="rounded-2xl border border-[#eee5d5] p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="font-semibold">{project.name}</p><p className="mt-1 text-xs text-[#8a8178]">{project.client} · {project.service}</p></div><StatusPill value={project.status} /></div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e8d8] pt-3 text-[11px] text-[#6f6862]"><span>Owner: <strong className="text-[#1c1917]">{project.owner}</strong></span><span>Next milestone: <strong className="text-[#1c1917]">{project.due}</strong></span></div>
                        </article>
                      ))}
                      {filteredAgencyProjects.length === 0 && <p className="py-10 text-center text-sm text-[#8a8178]">No sample projects match your search.</p>}
                    </div>
                  </section>
                </div>
                <p className="mt-4 rounded-xl bg-[#fff4de] p-4 text-xs leading-5 text-[#76501c]">Agency operations are shown as a planning surface. Client records, staff assignments, task updates, contracts and invoices are not connected or editable in this preview.</p>
              </>
            )}

            {section === "Brands" && (
              <div className="grid gap-4 lg:grid-cols-2">
                {brands.map((brand) => (
                  <article key={brand.name} className="rounded-[24px] border border-[#e9ddc3] bg-white p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-4">
                      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#edf3e9] text-[#17452e]"><Icon name="building" size={21} /></span>
                      <StatusPill value={brand.status} />
                    </div>
                    <h2 className="mt-5 font-display text-xl font-semibold">{brand.name}</h2>
                    <p className="mt-1 text-sm text-[#6f6862]">{brand.category}</p>
                    <p className="mt-4 border-t border-[#f0e8d8] pt-3 text-xs text-[#8a8178]">{brand.location} · Synthetic sample</p>
                  </article>
                ))}
              </div>
            )}

            {section === "Users" && (
              <section className="overflow-hidden rounded-[26px] border border-[#e9ddc3] bg-white">
                <div className="border-b border-[#f0e8d8] p-5 sm:p-6"><h2 className="font-display text-xl font-semibold">Sample user directory</h2><p className="mt-1 text-xs text-[#8a8178]">Test identities only. No real account information is loaded.</p></div>
                <div className="divide-y divide-[#f0e8d8]">
                  {users.map((user) => <div key={user.email} className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6"><span className="grid h-10 w-10 place-items-center rounded-full bg-[#f2eadb] text-xs font-bold text-[#17452e]">{user.name.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{user.name}</p><p className="truncate text-xs text-[#8a8178]">{user.email}</p></div><span className="rounded-full bg-[#f7f2e7] px-3 py-1 text-xs text-[#6f6862]">{user.role}</span><StatusPill value={user.status} /></div>)}
                </div>
              </section>
            )}

            {section === "Reports & moderation" && (
              <div className="space-y-3">
                {reports.map((report) => <article key={report.title} className="rounded-[22px] border border-[#e9ddc3] bg-white p-5 sm:flex sm:items-center sm:gap-5"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#fde8e3] text-[#a33b22]"><Icon name="alert" /></span><div className="mt-3 min-w-0 flex-1 sm:mt-0"><p className="font-semibold">{report.title}</p><p className="mt-1 text-xs text-[#8a8178]">{report.target} · {report.category}</p></div><StatusPill value={report.priority} /></article>)}
                <p className="rounded-xl bg-[#fff4de] p-4 text-xs leading-5 text-[#76501c]">Illustrative moderation records only. No report is submitted, changed or resolved from this page.</p>
              </div>
            )}

            {section === "Analytics" && (
              <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
                <section className="rounded-[26px] border border-[#e9ddc3] bg-white p-5 sm:p-6"><h2 className="font-display text-xl font-semibold">Sample campaign activity</h2><p className="mt-1 text-xs text-[#8a8178]">Illustrative percentages · Not live analytics</p><div className="mt-7 space-y-5">{[["Launch week",78],["Festive push",44],["City culture",62]].map(([label, value]) => <div key={label}><div className="mb-2 flex justify-between text-xs"><span className="font-semibold">{label}</span><span className="text-[#8a8178]">{value}%</span></div><div className="h-2.5 overflow-hidden rounded-full bg-[#f2eadb]"><div className="h-full rounded-full bg-[#17452e]" style={{ width: value + "%" }} /></div></div>)}</div></section>
                <section className="rounded-[26px] border border-[#e9ddc3] bg-[#fff4de] p-5 sm:p-6"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[#a93618]"><Icon name="chart" /></span><h2 className="mt-5 font-display text-xl font-semibold">Analytics comes next</h2><p className="mt-2 text-sm leading-6 text-[#6f6862]">This foundation defines the visual language for reporting. Live aggregates, filters and export will be connected only after database and access checks.</p></section>
              </div>
            )}

            {section === "Admin & roles" && (
              <section className="overflow-hidden rounded-[26px] border border-[#e9ddc3] bg-white">
                <div className="border-b border-[#f0e8d8] p-5 sm:p-6"><h2 className="font-display text-xl font-semibold">Role structure</h2><p className="mt-1 text-xs text-[#8a8178]">Proposed workspace roles · no assignments are loaded or editable</p></div>
                <div className="divide-y divide-[#f0e8d8]">
                  {[["Super Admin","Platform ownership, recovery and critical settings"],["Admin","Daily platform operations and approved management"],["Moderator","Creator, campaign and report moderation"],["Support","Account support and issue triage"],["Auditor","Read-only access to approved audit information"]].map(([role, description]) => <div key={role} className="flex flex-col gap-1 px-5 py-4 sm:px-6"><p className="text-sm font-semibold">{role}</p><p className="text-xs leading-5 text-[#8a8178]">{description}</p></div>)}
                </div>
              </section>
            )}

            {!["Overview", "Creators", "Campaigns", "Collaborations & Deals", "Agency Management", "Brands", "Users", "Reports & moderation", "Analytics", "Admin & roles"].includes(section) && <EmptyModule section={section} />}
          </div>

          <footer className="border-t border-[#e9ddc3] px-4 py-5 text-center text-[10px] leading-5 text-[#8a8178] sm:px-6 lg:px-9">
            YaarLink Admin UI Foundation · Synthetic preview · No Production database or privileged actions connected.
          </footer>
        </div>
      </div>
    </div>
  );
}
