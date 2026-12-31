"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  AGENCY_CLIENTS,
  AGENCY_PROJECTS,
  AUDIT_EVENTS,
  BRANDS,
  CAMPAIGNS,
  CREATORS,
  DEAL_STAGES,
  DEALS,
  HEALTH_SERVICES,
  NOTIFICATIONS,
  PERMISSION_MATRIX,
  REPORTS,
  ROLES,
  SECURITY_SESSIONS,
  USERS,
  type AgencyClient,
  type AgencyProject,
  type AdminModuleDefinition,
  type AdminModuleId,
  type AuditEvent,
  type Brand,
  type Campaign,
  type Creator,
  type Deal,
  type DemoUser,
  type NotificationItem,
  type ReportCase,
} from "./admin-preview-data";
import {
  ActivityBars,
  AdminIcon,
  DataTable,
  DetailList,
  EmptyState,
  FilterToolbar,
  PageHeading,
  Pagination,
  SectionCard,
  SearchInput,
  StatCard,
  StatusBadge,
  Tabs,
  type DataColumn,
  type IconName,
} from "./admin-preview-ui";
import styles from "./admin-preview.module.css";

export type DetailState = {
  title: string;
  eyebrow?: string;
  content: ReactNode;
  footer?: ReactNode;
};

export type ModuleViewProps = {
  module: AdminModuleDefinition;
  onNavigate: (id: AdminModuleId) => void;
  onOpenDetail: (detail: DetailState) => void;
  onNotice: (message: string) => void;
};

function ModuleHeading({ module, actions }: { module: AdminModuleDefinition; actions?: ReactNode }) {
  return <PageHeading eyebrow={`${module.group} / synthetic workspace`} title={module.id === "overview" ? "Operations overview" : module.label} description={module.description} actions={actions} />;
}

function DemoNote({ children }: { children: ReactNode }) {
  return <div className={styles.inlineNote}><AdminIcon name="info" /><p>{children}</p></div>;
}

function DemoDisabledButton({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <button type="button" disabled className={`${styles.buttonSecondary} ${className}`} title="Unavailable in this local demonstration">{children}</button>;
}

function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "Y";
  return <span className={`${styles.avatar} ${small ? styles.avatarSmall : ""}`} aria-hidden="true">{initials}</span>;
}

function RecordName({ name, meta }: { name: string; meta?: string }) {
  return <div className={styles.recordName}><Avatar name={name} small /><div><strong>{name}</strong>{meta && <span>{meta}</span>}</div></div>;
}

function DetailNote({ children }: { children: ReactNode }) {
  return <div className={styles.detailNote}><AdminIcon name="info" /><p>{children}</p></div>;
}

function TrendChart({ values, labels, label }: { values: number[]; labels: string[]; label: string }) {
  const points = values.map((value, index) => `${20 + index * (260 / Math.max(values.length - 1, 1))},${150 - value * 1.15}`).join(" ");
  return (
    <div className={styles.trendChartWrap}>
      <svg className={styles.trendChart} viewBox="0 0 300 170" role="img" aria-label={label}>
        <path d="M20 30H280M20 75H280M20 120H280M20 150H280" className={styles.chartGrid} />
        <polyline points={points} className={styles.trendLine} />
        {values.map((value, index) => <circle key={labels[index] ?? index} cx={20 + index * (260 / Math.max(values.length - 1, 1))} cy={150 - value * 1.15} r="4" className={styles.trendPoint} />)}
      </svg>
      <div className={styles.chartLabels}>{labels.map((item) => <span key={item}>{item}</span>)}</div>
    </div>
  );
}

type DirectoryFilter<T> = {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  matches: (row: T, value: string) => boolean;
};

type DirectoryStat = {
  label: string;
  value: string | number;
  detail?: string;
  icon?: IconName;
  tone?: "default" | "green" | "terracotta" | "sun" | "muted";
};

function DirectoryView<T extends { id: string }>({
  rows,
  columns,
  stats,
  filters,
  searchText,
  searchPlaceholder,
  directoryTitle,
  detail,
  onOpenDetail,
  sortOptions,
  sortRows,
  extra,
  pageSize = 5,
  emptyMessage,
}: {
  rows: T[];
  columns: DataColumn<T>[];
  stats: DirectoryStat[];
  filters: DirectoryFilter<T>[];
  searchText: (row: T) => string;
  searchPlaceholder: string;
  directoryTitle: string;
  detail: (row: T) => DetailState;
  onOpenDetail: (state: DetailState) => void;
  sortOptions?: { value: string; label: string }[];
  sortRows?: (rows: T[], sort: string) => T[];
  extra?: ReactNode;
  pageSize?: number;
  emptyMessage?: string;
}) {
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>(() => Object.fromEntries(filters.map((filter) => [filter.id, "all"])));
  const [sort, setSort] = useState(sortOptions?.[0]?.value ?? "name");
  const [page, setPage] = useState(1);

  const filteredRows = useMemo(() => rows.filter((row) => {
    const matchesQuery = searchText(row).toLowerCase().includes(query.trim().toLowerCase());
    return matchesQuery && filters.every((filter) => {
      const value = filterValues[filter.id] ?? "all";
      return value === "all" || filter.matches(row, value);
    });
  }), [filters, filterValues, query, rows, searchText]);

  const sortedRows = useMemo(() => {
    if (sortRows) return sortRows(filteredRows, sort);
    return [...filteredRows].sort((a, b) => searchText(a).localeCompare(searchText(b)));
  }, [filteredRows, searchText, sort, sortRows]);

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const reset = () => {
    setQuery("");
    setFilterValues(Object.fromEntries(filters.map((filter) => [filter.id, "all"])));
    setSort(sortOptions?.[0]?.value ?? "name");
    setPage(1);
  };

  return (
    <>
      <div className={styles.statsGrid}>{stats.map((stat) => <StatCard key={stat.label} {...stat} />)}</div>
      <SectionCard title={directoryTitle} description="Search, filter and open any synthetic record to inspect its demonstration details.">
        <FilterToolbar resultLabel={`${sortedRows.length} of ${rows.length} records`} onReset={reset}>
          <SearchInput value={query} onChange={(value) => { setQuery(value); setPage(1); }} placeholder={searchPlaceholder} label={`Search ${directoryTitle}`} />
          {filters.map((filter) => <label className={styles.selectLabel} key={filter.id}><span>{filter.label}</span><select aria-label={filter.label} value={filterValues[filter.id] ?? "all"} onChange={(event) => { setFilterValues((current) => ({ ...current, [filter.id]: event.target.value })); setPage(1); }}>{filter.options.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>)}
          {sortOptions && <label className={styles.selectLabel}><span>Sort by</span><select aria-label="Sort directory" value={sort} onChange={(event) => setSort(event.target.value)}>{sortOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label>}
        </FilterToolbar>
        <DataTable columns={columns} rows={visibleRows} onView={(row) => onOpenDetail(detail(row))} emptyMessage={emptyMessage} />
        {sortedRows.length > 0 && <Pagination page={currentPage} pageCount={pageCount} total={sortedRows.length} pageSize={pageSize} onPageChange={setPage} />}
      </SectionCard>
      {extra}
    </>
  );
}

function OverviewModule({ module, onNavigate }: ModuleViewProps) {
  const pendingReviews = CREATORS.filter((creator) => creator.status === "review").length + REPORTS.filter((report) => report.status === "open").length;
  const stats = [
    { label: "Demo creators", value: CREATORS.length, detail: "Synthetic directory", icon: "creators" as IconName, tone: "green" as const },
    { label: "Active campaigns", value: CAMPAIGNS.filter((campaign) => campaign.lifecycle === "live").length, detail: "Synthetic campaigns", icon: "campaigns" as IconName },
    { label: "Collaboration pipeline", value: DEALS.length, detail: "Across 7 demo stages", icon: "deals" as IconName, tone: "terracotta" as const },
    { label: "Agency clients", value: AGENCY_CLIENTS.length, detail: "Future operations model", icon: "agency" as IconName, tone: "sun" as const },
    { label: "Pending reviews", value: pendingReviews, detail: "Requires attention in demo", icon: "reports" as IconName, tone: "terracotta" as const },
    { label: "Open alerts", value: 3, detail: "Synthetic operational alerts", icon: "alert" as IconName, tone: "muted" as const },
  ];
  return (
    <>
      <ModuleHeading module={module} actions={<button type="button" className={styles.buttonPrimary} onClick={() => onNavigate("reports")}>Open review queue<AdminIcon name="arrow" /></button>} />
      <div className={`${styles.statsGrid} ${styles.statsGridSix}`}>{stats.map((stat) => <StatCard key={stat.label} {...stat} />)}</div>
      <div className={styles.dashboardGrid}>
        <SectionCard title="Marketplace pulse" description="Synthetic weekly activity across demo marketplace events." action={<span className={styles.subtleTag}>7-day view</span>}>
          <ActivityBars values={[42, 58, 49, 72, 66, 84, 61]} labels={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]} label="Synthetic weekly marketplace activity: Monday 42, Tuesday 58, Wednesday 49, Thursday 72, Friday 66, Saturday 84, Sunday 61" />
          <div className={styles.chartLegend}><span><i className={styles.legendGreen} />Marketplace events</span><span><i className={styles.legendSun} />Demo volume</span></div>
        </SectionCard>
        <SectionCard title="Operations queue" description="Synthetic items that need a human review." action={<button type="button" className={styles.textButton} onClick={() => onNavigate("reports")}>View all<AdminIcon name="arrow" /></button>}>
          <div className={styles.queueList}>
            {[{ label: "Creator profiles", count: CREATORS.filter((creator) => creator.status === "review").length, module: "creators" as AdminModuleId }, { label: "Campaign reviews", count: CAMPAIGNS.filter((campaign) => campaign.review === "pending").length, module: "campaigns" as AdminModuleId }, { label: "Moderation cases", count: REPORTS.filter((report) => report.status === "open").length, module: "reports" as AdminModuleId }].map((item) => <button type="button" key={item.label} onClick={() => onNavigate(item.module)}><span className={styles.queueIcon}><AdminIcon name={item.module === "reports" ? "reports" : item.module === "campaigns" ? "campaigns" : "creators"} /></span><span><strong>{item.label}</strong><small>Synthetic review queue</small></span><b>{item.count}</b><AdminIcon name="chevron" /></button>)}
          </div>
        </SectionCard>
        <SectionCard title="Creator activity" description="A small synthetic activity sample.">
          <div className={styles.activityList}>{CREATORS.slice(0, 4).map((creator) => <div key={creator.id}><RecordName name={creator.name} meta={creator.handle} /><span><StatusBadge status={creator.status} /><small>{creator.lastActive}</small></span></div>)}</div>
        </SectionCard>
        <SectionCard title="Brand activity" description="Synthetic brand and campaign signals.">
          <div className={styles.activityList}>{BRANDS.slice(0, 4).map((brand) => <div key={brand.id}><RecordName name={brand.name} meta={brand.category} /><span><strong>{brand.campaigns} campaigns</strong><small>{brand.location}</small></span></div>)}</div>
        </SectionCard>
        <SectionCard title="Agency operations" description="Delivery health for the proposed agency model.">
          <div className={styles.projectHealthList}>{AGENCY_PROJECTS.slice(0, 3).map((project) => <div key={project.id}><div><strong>{project.name}</strong><StatusBadge status={project.health} /></div><span><i style={{ "--progress": project.delivery } as CSSProperties} /><b>{project.delivery}</b></span><small>{project.milestone} · {project.due}</small></div>)}</div>
        </SectionCard>
        <SectionCard title="Recent administrative activity" description="Synthetic audit events, not a live audit stream.">
          <div className={styles.timelineList}>{AUDIT_EVENTS.slice(0, 4).map((event) => <div key={event.id}><span className={styles.timelineDot} /><div><strong>{event.event}</strong><p>{event.admin} · {event.target}</p><small>{event.timestamp}</small></div></div>)}</div>
        </SectionCard>
      </div>
      <div className={styles.twoColumnGrid}>
        <SectionCard title="Important alerts" description="Simulated signals for preview review.">
          <div className={styles.alertList}>
            <div><AdminIcon name="alert" /><span><strong>Synthetic campaign review</strong><p>Festive Kitchen Push is waiting for a demo review.</p></span><StatusBadge status="attention" /></div>
            <div><AdminIcon name="clock" /><span><strong>Synthetic deal negotiation</strong><p>Northwind Snacks and Sana Cooks have a proposed fee.</p></span><StatusBadge status="pending" /></div>
            <div><AdminIcon name="database" /><span><strong>No live connection</strong><p>These alerts are local fixtures and cannot trigger action.</p></span><StatusBadge status="demo" /></div>
          </div>
        </SectionCard>
        <SectionCard title="Quick navigation" description="Jump to frequently used synthetic workspaces.">
          <div className={styles.quickGrid}>{ADMIN_MODULES_FOR_QUICK_LINKS.map((item) => <button type="button" key={item.id} onClick={() => onNavigate(item.id)}><AdminIcon name={item.icon} /><span>{item.label}</span><AdminIcon name="arrow" /></button>)}</div>
        </SectionCard>
      </div>
      <DemoNote>All metrics, activity and alerts on this screen are synthetic fixtures. Quick navigation only changes the local preview module.</DemoNote>
    </>
  );
}

const ADMIN_MODULES_FOR_QUICK_LINKS: { id: AdminModuleId; label: string; icon: IconName }[] = [
  { id: "creators", label: "Creator directory", icon: "creators" },
  { id: "campaigns", label: "Campaigns", icon: "campaigns" },
  { id: "deals", label: "Collaboration pipeline", icon: "deals" },
  { id: "agency", label: "Agency delivery", icon: "agency" },
  { id: "analytics", label: "Analytics", icon: "analytics" },
  { id: "health", label: "System health", icon: "health" },
];

function CreatorsModule({ module, onOpenDetail }: ModuleViewProps) {
  const columns: DataColumn<Creator>[] = [
    { label: "Creator", render: (creator) => <RecordName name={creator.name} meta={creator.handle} /> },
    { label: "Niche", render: (creator) => <><strong>{creator.niche}</strong><span className={styles.cellMeta}>{creator.category}</span></> },
    { label: "Audience", render: (creator) => <><strong>{creator.audience}</strong><span className={styles.cellMeta}>{creator.followers} followers</span></> },
    { label: "Verification", render: (creator) => creator.verified ? <StatusBadge status="verified" /> : <StatusBadge status="pending" /> },
    { label: "Status", render: (creator) => <StatusBadge status={creator.status} /> },
    { label: "Last active", render: (creator) => <span className={styles.cellMeta}>{creator.lastActive}</span> },
  ];
  const detail = (creator: Creator): DetailState => ({
    title: creator.name,
    eyebrow: "Synthetic creator profile",
    content: <><div className={styles.profileHero}><Avatar name={creator.name} /><div><h3>{creator.handle}</h3><StatusBadge status={creator.status} /></div></div><DetailList items={[{ label: "Niche", value: creator.niche }, { label: "Audience band", value: creator.audience }, { label: "Followers", value: creator.followers }, { label: "Location", value: creator.location }, { label: "Verification", value: creator.verified ? "Verified in synthetic fixture" : "Not verified in synthetic fixture" }, { label: "Joined", value: creator.joined }, { label: "Last active", value: creator.lastActive }]} /><p className={styles.detailCopy}>{creator.bio}</p><DetailNote>This is a fictional profile preview. No profile, verification or review action has been performed.</DetailNote></>,
    footer: <DemoDisabledButton>Review profile (demo only)</DemoDisabledButton>,
  });
  return <><ModuleHeading module={module} /><DirectoryView rows={CREATORS} columns={columns} stats={[{ label: "Demo creators", value: CREATORS.length, detail: "Synthetic profiles", icon: "creators", tone: "green" }, { label: "Verified examples", value: CREATORS.filter((creator) => creator.verified).length, detail: "Fixture verification", icon: "check" }, { label: "In review", value: CREATORS.filter((creator) => creator.status === "review").length, detail: "Synthetic review queue", icon: "clock", tone: "sun" }, { label: "Flagged examples", value: CREATORS.filter((creator) => creator.status === "flagged").length, detail: "No action taken", icon: "alert", tone: "terracotta" }]} filters={[{ id: "category", label: "Category", options: [{ value: "all", label: "All categories" }, ...Array.from(new Set(CREATORS.map((creator) => creator.category))).map((category) => ({ value: category, label: category }))], matches: (creator, value) => creator.category === value }, { id: "status", label: "Status", options: [{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "review", label: "In review" }, { value: "flagged", label: "Flagged" }], matches: (creator, value) => creator.status === value }]} searchText={(creator) => `${creator.name} ${creator.handle} ${creator.niche} ${creator.location}`} searchPlaceholder="Search name, handle or niche…" directoryTitle="Creator directory" detail={detail} onOpenDetail={onOpenDetail} sortOptions={[{ value: "name", label: "Name A–Z" }, { value: "audience", label: "Audience size" }]} sortRows={(rows, sort) => [...rows].sort((a, b) => sort === "audience" ? b.followers.localeCompare(a.followers) : a.name.localeCompare(b.name))} extra={<SectionCard title="Synthetic review queue" description="A layout preview only; no profile decision is connected."><div className={styles.compactList}>{CREATORS.filter((creator) => creator.status === "review").map((creator) => <button type="button" key={creator.id} onClick={() => onOpenDetail(detail(creator))}><RecordName name={creator.name} meta={creator.niche} /><StatusBadge status="review" /><AdminIcon name="chevron" /></button>)}</div></SectionCard>} /></>;
}

function CampaignsModule({ module, onOpenDetail }: ModuleViewProps) {
  const columns: DataColumn<Campaign>[] = [
    { label: "Campaign", render: (campaign) => <RecordName name={campaign.title} meta={campaign.id.toUpperCase()} /> },
    { label: "Brand", render: (campaign) => <><strong>{campaign.brand}</strong><span className={styles.cellMeta}>{campaign.creators} demo creators</span></> },
    { label: "Objective", render: (campaign) => <span className={styles.objectiveCell}>{campaign.objective}</span> },
    { label: "Budget", render: (campaign) => <strong>{campaign.budget}</strong> },
    { label: "Lifecycle", render: (campaign) => <StatusBadge status={campaign.lifecycle} /> },
    { label: "Review", render: (campaign) => <StatusBadge status={campaign.review} /> },
  ];
  const detail = (campaign: Campaign): DetailState => ({
    title: campaign.title,
    eyebrow: "Synthetic campaign detail",
    content: <><DetailList items={[{ label: "Brand", value: campaign.brand }, { label: "Objective", value: campaign.objective }, { label: "Budget", value: campaign.budget }, { label: "Lifecycle", value: <StatusBadge status={campaign.lifecycle} /> }, { label: "Review", value: <StatusBadge status={campaign.review} /> }, { label: "Flight dates", value: `${campaign.start} — ${campaign.end}` }, { label: "Creator allocation", value: `${campaign.creators} synthetic creators` }]} /><div className={styles.lifecycleTrack}>{["Draft", "Review", "Live", "Completed"].map((step) => <span key={step} className={campaign.lifecycle.toLowerCase() === step.toLowerCase() ? styles.lifecycleCurrent : ""}>{step}</span>)}</div><DetailNote>Budget and lifecycle values are synthetic. No campaign approval or status change is available in this preview.</DetailNote></>,
    footer: <DemoDisabledButton>Approve campaign (demo only)</DemoDisabledButton>,
  });
  return <><ModuleHeading module={module} /><DirectoryView rows={CAMPAIGNS} columns={columns} stats={[{ label: "Demo campaigns", value: CAMPAIGNS.length, detail: "Synthetic briefs", icon: "campaigns", tone: "green" }, { label: "Live examples", value: CAMPAIGNS.filter((campaign) => campaign.lifecycle === "live").length, detail: "Synthetic lifecycle", icon: "health" }, { label: "Pending review", value: CAMPAIGNS.filter((campaign) => campaign.review === "pending").length, detail: "No approval performed", icon: "clock", tone: "sun" }, { label: "Demo budget", value: "₹14.8L", detail: "Synthetic total", icon: "briefcase", tone: "terracotta" }]} filters={[{ id: "lifecycle", label: "Lifecycle", options: [{ value: "all", label: "All lifecycle stages" }, ...Array.from(new Set(CAMPAIGNS.map((campaign) => campaign.lifecycle))).map((lifecycle) => ({ value: lifecycle, label: lifecycle[0]?.toUpperCase() + lifecycle.slice(1) }))], matches: (campaign, value) => campaign.lifecycle === value }, { id: "review", label: "Review", options: [{ value: "all", label: "All review states" }, { value: "pending", label: "Pending" }, { value: "approved", label: "Approved" }], matches: (campaign, value) => campaign.review === value }]} searchText={(campaign) => `${campaign.title} ${campaign.brand} ${campaign.objective}`} searchPlaceholder="Search campaign or brand…" directoryTitle="Campaign listing" detail={detail} onOpenDetail={onOpenDetail} sortOptions={[{ value: "name", label: "Campaign A–Z" }, { value: "budget", label: "Budget" }]} sortRows={(rows, sort) => [...rows].sort((a, b) => sort === "budget" ? b.budget.localeCompare(a.budget) : a.title.localeCompare(b.title))} /></>;
}

function DealsModule({ module, onOpenDetail }: ModuleViewProps) {
  const [view, setView] = useState("pipeline");
  const rows = DEALS.filter((deal) => view === "pipeline" || (view === "attention" ? deal.approval !== "completed" && deal.approval !== "agreed" : deal.stage === "Completion"));
  const columns: DataColumn<Deal>[] = [
    { label: "Collaboration", render: (deal) => <RecordName name={deal.creator} meta={`${deal.brand} · ${deal.campaign}`} /> },
    { label: "Stage", render: (deal) => <StatusBadge status={deal.stage} /> },
    { label: "Fee", render: (deal) => <><strong>{deal.fee}</strong><span className={styles.cellMeta}>Direct arrangement</span></> },
    { label: "Deliverables", render: (deal) => <span className={styles.objectiveCell}>{deal.deliverables}</span> },
    { label: "Content", render: (deal) => <StatusBadge status={deal.content} /> },
    { label: "Approval", render: (deal) => <StatusBadge status={deal.approval} /> },
  ];
  const detail = (deal: Deal): DetailState => {
    const currentStage = DEAL_STAGES.findIndex((stage) => stage === deal.stage);
    return { title: `${deal.creator} × ${deal.brand}`, eyebrow: "Synthetic collaboration timeline", content: <><DetailList items={[{ label: "Campaign", value: deal.campaign }, { label: "Current stage", value: <StatusBadge status={deal.stage} /> }, { label: "Fee", value: deal.fee }, { label: "Deliverables", value: deal.deliverables }, { label: "Content submission", value: <StatusBadge status={deal.content} /> }, { label: "Approval", value: <StatusBadge status={deal.approval} /> }, { label: "Last updated", value: deal.updated }]} /><div className={styles.workflowList}><p className={styles.detailLabel}>Deal timeline</p><ol>{DEAL_STAGES.map((stage, index) => <li key={stage} className={index < currentStage ? styles.workflowComplete : index === currentStage ? styles.workflowCurrent : ""}><span>{index < currentStage ? <AdminIcon name="check" /> : index + 1}</span><div><strong>{stage}</strong><small>{index === currentStage ? "Current synthetic stage" : index < currentStage ? "Completed in fixture" : "Upcoming in fixture"}</small></div></li>)}</ol></div><DetailNote>Brands and creators agree and handle payments directly outside YaarLink. No payment, escrow or stage update is connected.</DetailNote></>, footer: <DemoDisabledButton>Update deal stage (demo only)</DemoDisabledButton> };
  };
  return <><ModuleHeading module={module} /><div className={styles.moduleTabs}><Tabs label="Collaboration views" active={view} onChange={setView} items={[{ id: "pipeline", label: "All deals", count: DEALS.length }, { id: "attention", label: "Needs attention", count: DEALS.filter((deal) => deal.approval !== "completed" && deal.approval !== "agreed").length }, { id: "completed", label: "Completed", count: DEALS.filter((deal) => deal.stage === "Completion").length }]} /></div><DirectoryView rows={rows} columns={columns} stats={[{ label: "Active pipeline", value: DEALS.filter((deal) => deal.stage !== "Completion").length, detail: "Synthetic collaborations", icon: "deals", tone: "green" }, { label: "In negotiation", value: DEALS.filter((deal) => deal.stage === "Negotiation").length, detail: "Fee discussion examples", icon: "clock", tone: "sun" }, { label: "Content in review", value: DEALS.filter((deal) => deal.approval === "in review" || deal.approval === "changes requested").length, detail: "Synthetic submissions", icon: "eye", tone: "terracotta" }, { label: "Completed", value: DEALS.filter((deal) => deal.stage === "Completion").length, detail: "Demo completion tracking", icon: "check" }]} filters={[{ id: "stage", label: "Workflow stage", options: [{ value: "all", label: "All stages" }, ...DEAL_STAGES.map((stage) => ({ value: stage, label: stage }))], matches: (deal, value) => deal.stage === value }, { id: "approval", label: "Approval", options: [{ value: "all", label: "All approval states" }, ...Array.from(new Set(DEALS.map((deal) => deal.approval))).map((approval) => ({ value: approval, label: approval[0]?.toUpperCase() + approval.slice(1) }))], matches: (deal, value) => deal.approval === value }]} searchText={(deal) => `${deal.creator} ${deal.brand} ${deal.campaign} ${deal.deliverables}`} searchPlaceholder="Search creator, brand or campaign…" directoryTitle="Collaboration pipeline" detail={detail} onOpenDetail={onOpenDetail} pageSize={6} extra={<SectionCard title="Workflow reference" description="The same seven-stage model is used throughout this preview."><div className={styles.workflowReference}>{DEAL_STAGES.map((stage, index) => <div key={stage}><span>{index + 1}</span><strong>{stage}</strong></div>)}</div><DemoNote>Application → Shortlist → Negotiation → Agreement → Content Creation → Review → Completion. Payments remain outside the platform.</DemoNote></SectionCard>} /></>;
}

function BrandsModule({ module, onOpenDetail }: ModuleViewProps) {
  const columns: DataColumn<Brand>[] = [
    { label: "Brand", render: (brand) => <RecordName name={brand.name} meta={brand.contact} /> },
    { label: "Category", render: (brand) => <span className={styles.objectiveCell}>{brand.category}</span> },
    { label: "Location", render: (brand) => <span className={styles.locationCell}><AdminIcon name="location" />{brand.location}</span> },
    { label: "Verification", render: (brand) => brand.verified ? <StatusBadge status="verified" /> : <StatusBadge status="pending" /> },
    { label: "Campaigns", render: (brand) => <strong>{brand.campaigns} <span className={styles.cellMeta}>demo</span></strong> },
    { label: "Status", render: (brand) => <StatusBadge status={brand.status} /> },
  ];
  const detail = (brand: Brand): DetailState => ({ title: brand.name, eyebrow: "Synthetic brand profile", content: <><div className={styles.profileHero}><Avatar name={brand.name} /><div><h3>{brand.contact}</h3><StatusBadge status={brand.status} /></div></div><DetailList items={[{ label: "Business category", value: brand.category }, { label: "Location", value: brand.location }, { label: "Verification", value: brand.verified ? "Verified in synthetic fixture" : "Pending in synthetic fixture" }, { label: "Campaign activity", value: `${brand.campaigns} demo campaigns` }, { label: "Joined", value: brand.joined }, { label: "Contact", value: brand.contact }]} /><p className={styles.detailCopy}>{brand.description}</p><DetailNote>Fictional brand information only. No brand verification or account action has been performed.</DetailNote></>, footer: <DemoDisabledButton>Review brand (demo only)</DemoDisabledButton> });
  return <><ModuleHeading module={module} /><DirectoryView rows={BRANDS} columns={columns} stats={[{ label: "Demo brands", value: BRANDS.length, detail: "Synthetic directory", icon: "brands", tone: "green" }, { label: "Verified examples", value: BRANDS.filter((brand) => brand.verified).length, detail: "Fixture status", icon: "check" }, { label: "Campaign activity", value: BRANDS.reduce((total, brand) => total + brand.campaigns, 0), detail: "Synthetic campaign links", icon: "campaigns", tone: "sun" }, { label: "In review", value: BRANDS.filter((brand) => brand.status === "review").length, detail: "No decision made", icon: "clock", tone: "terracotta" }]} filters={[{ id: "category", label: "Category", options: [{ value: "all", label: "All categories" }, ...Array.from(new Set(BRANDS.map((brand) => brand.category))).map((category) => ({ value: category, label: category }))], matches: (brand, value) => brand.category === value }, { id: "status", label: "Status", options: [{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "review", label: "In review" }], matches: (brand, value) => brand.status === value }]} searchText={(brand) => `${brand.name} ${brand.category} ${brand.location} ${brand.contact}`} searchPlaceholder="Search brand, category or location…" directoryTitle="Brand directory" detail={detail} onOpenDetail={onOpenDetail} /></>;
}

function AgencyModule({ module, onOpenDetail }: ModuleViewProps) {
  const [tab, setTab] = useState("clients");
  const [query, setQuery] = useState("");
  const filteredClients = AGENCY_CLIENTS.filter((client) => `${client.name} ${client.category} ${client.owner}`.toLowerCase().includes(query.toLowerCase()));
  const clientDetail = (client: AgencyClient): DetailState => ({ title: client.name, eyebrow: "Synthetic agency client", content: <><DetailList items={[{ label: "Category", value: client.category }, { label: "Services purchased", value: client.services }, { label: "Account owner", value: client.owner }, { label: "Onboarding", value: <StatusBadge status={client.onboarding} /> }, { label: "Projects", value: `${client.projects} demo projects` }, { label: "Status", value: <StatusBadge status={client.status} /> }]} /><DetailNote>This client record is a fixture for the future CRM and agency workflow. No ownership or onboarding change is connected.</DetailNote></>, footer: <DemoDisabledButton>Update client (demo only)</DemoDisabledButton> });
  const projectDetail = (project: AgencyProject): DetailState => ({ title: project.name, eyebrow: "Synthetic agency project", content: <><DetailList items={[{ label: "Client", value: project.client }, { label: "Project health", value: <StatusBadge status={project.health} /> }, { label: "Current milestone", value: project.milestone }, { label: "Due date", value: project.due }, { label: "Delivery tracking", value: project.delivery }, { label: "Team responsibilities", value: project.team }]} /><div className={styles.projectHealthList}><div><div><strong>Demo delivery progress</strong><b>{project.delivery}</b></div><span><i style={{ "--progress": project.delivery } as CSSProperties} /><b>{project.delivery}</b></span></div></div><DetailNote>Milestones, ownership and delivery values are synthetic. No project or task has been updated.</DetailNote></>, footer: <DemoDisabledButton>Update project (demo only)</DemoDisabledButton> });
  return <><ModuleHeading module={module} /><div className={styles.statsGrid}>{[{ label: "Demo clients", value: AGENCY_CLIENTS.length, detail: "Future agency model", icon: "agency" as IconName, tone: "green" as const }, { label: "Active projects", value: AGENCY_PROJECTS.length, detail: "Synthetic delivery", icon: "briefcase" as IconName }, { label: "On track", value: AGENCY_PROJECTS.filter((project) => project.health === "on track").length, detail: "Project health fixtures", icon: "check" as IconName }, { label: "Needs attention", value: AGENCY_PROJECTS.filter((project) => project.health === "at risk").length, detail: "Synthetic risk indicator", icon: "alert" as IconName, tone: "terracotta" as const }].map((stat) => <StatCard key={stat.label} {...stat} />)}</div><div className={styles.moduleTabs}><Tabs label="Agency management views" active={tab} onChange={setTab} items={[{ id: "clients", label: "Client accounts", count: AGENCY_CLIENTS.length }, { id: "projects", label: "Delivery projects", count: AGENCY_PROJECTS.length }, { id: "team", label: "Team responsibilities" }]} /></div><div role="tabpanel" aria-label={tab === "clients" ? "Client accounts" : tab === "projects" ? "Delivery projects" : "Team responsibilities"}>{tab === "clients" && <SectionCard title="Client accounts" description="Synthetic CRM-ready client and service ownership."><FilterToolbar resultLabel={`${filteredClients.length} of ${AGENCY_CLIENTS.length} clients`} onReset={() => setQuery("")}><SearchInput value={query} onChange={setQuery} placeholder="Search clients or owners…" label="Search agency clients" /></FilterToolbar><DataTable columns={[{ label: "Client", render: (client: AgencyClient) => <RecordName name={client.name} meta={client.category} /> }, { label: "Services purchased", render: (client: AgencyClient) => <span className={styles.objectiveCell}>{client.services}</span> }, { label: "Account owner", render: (client: AgencyClient) => client.owner }, { label: "Onboarding", render: (client: AgencyClient) => <StatusBadge status={client.onboarding} /> }, { label: "Projects", render: (client: AgencyClient) => <strong>{client.projects}</strong> }]} rows={filteredClients} onView={(client) => onOpenDetail(clientDetail(client))} emptyMessage="No synthetic agency clients match this search." /></SectionCard>}{tab === "projects" && <><SectionCard title="Projects & milestones" description="Synthetic delivery tracking and health indicators."><div className={styles.projectGrid}>{AGENCY_PROJECTS.map((project) => <button type="button" key={project.id} onClick={() => onOpenDetail(projectDetail(project))}><div><StatusBadge status={project.health} /><AdminIcon name="chevron" /></div><h3>{project.name}</h3><p>{project.client}</p><span><i style={{ "--progress": project.delivery } as CSSProperties} /><b>{project.delivery}</b></span><small>{project.milestone} · {project.due}</small></button>)}</div></SectionCard><SectionCard title="Tasks & milestones" description="A synthetic delivery snapshot."><div className={styles.taskList}>{AGENCY_PROJECTS.map((project) => <div key={project.id}><span className={styles.taskCheck}><AdminIcon name="check" /></span><div><strong>{project.milestone}</strong><p>{project.name} · {project.team}</p></div><StatusBadge status={project.health} /></div>)}</div></SectionCard></>}{tab === "team" && <SectionCard title="Team responsibilities" description="Synthetic owners for the proposed agency operating model."><div className={styles.teamGrid}>{[{ name: "Meera (demo)", role: "Client ownership", task: "Acme Glow and Lumen account coordination" }, { name: "Dev (demo)", role: "Production", task: "Northwind content and campaign delivery" }, { name: "Nila (demo)", role: "Agency operations", task: "Terra onboarding and creator matching" }, { name: "Aarav (demo)", role: "Client success", task: "Orbit prospect onboarding" }].map((member) => <div key={member.name}><RecordName name={member.name} meta={member.role} /><p>{member.task}</p><StatusBadge status="demo" /></div>)}</div></SectionCard>}</div><DemoNote>Agency management is a frontend model only. It is ready for future CRM integration but is not connected to a CRM or backend workflow.</DemoNote></>;
}

function UsersModule({ module, onOpenDetail }: ModuleViewProps) {
  const columns: DataColumn<DemoUser>[] = [
    { label: "User", render: (user) => <RecordName name={user.name} meta={user.email} /> },
    { label: "Role", render: (user) => <span className={styles.rolePill}>{user.role}</span> },
    { label: "Account status", render: (user) => <StatusBadge status={user.status} /> },
    { label: "Registered", render: (user) => <span className={styles.cellMeta}>{user.registered}</span> },
    { label: "Last activity", render: (user) => <span className={styles.cellMeta}>{user.lastActive}</span> },
    { label: "Location", render: (user) => <span className={styles.locationCell}><AdminIcon name="location" />{user.location}</span> },
  ];
  const detail = (user: DemoUser): DetailState => ({ title: user.name, eyebrow: "Synthetic user detail", content: <><DetailList items={[{ label: "Email", value: user.email }, { label: "Role", value: user.role }, { label: "Account status", value: <StatusBadge status={user.status} /> }, { label: "Registered", value: user.registered }, { label: "Last activity", value: user.lastActive }, { label: "Location", value: user.location }]} /><div className={styles.activityList}><div><RecordName name={user.name} meta="Synthetic account activity" /><span><StatusBadge status={user.status} /></span></div></div><DetailNote>No account, role or status change is available in this demonstration.</DetailNote></>, footer: <DemoDisabledButton>Manage account (demo only)</DemoDisabledButton> });
  return <><ModuleHeading module={module} /><DirectoryView rows={USERS} columns={columns} stats={[{ label: "Demo users", value: USERS.length, detail: "Synthetic directory", icon: "users", tone: "green" }, { label: "Creators", value: USERS.filter((user) => user.role === "Creator").length, detail: "Synthetic roles", icon: "creators" }, { label: "Brands", value: USERS.filter((user) => user.role === "Brand").length, detail: "Synthetic roles", icon: "brands", tone: "sun" }, { label: "Admin team", value: USERS.filter((user) => ["Admin", "Moderator"].includes(user.role)).length, detail: "Demo role examples", icon: "shield", tone: "terracotta" }]} filters={[{ id: "role", label: "Role", options: [{ value: "all", label: "All roles" }, ...Array.from(new Set(USERS.map((user) => user.role))).map((role) => ({ value: role, label: role }))], matches: (user, value) => user.role === value }, { id: "status", label: "Account status", options: [{ value: "all", label: "All statuses" }, { value: "active", label: "Active" }, { value: "review", label: "In review" }, { value: "suspended", label: "Suspended" }], matches: (user, value) => user.status === value }]} searchText={(user) => `${user.name} ${user.email} ${user.role} ${user.location}`} searchPlaceholder="Search user, email or role…" directoryTitle="User directory" detail={detail} onOpenDetail={onOpenDetail} /></>;
}

function ReportsModule({ module, onOpenDetail }: ModuleViewProps) {
  const columns: DataColumn<ReportCase>[] = [
    { label: "Case", render: (report) => <RecordName name={report.caseId} meta={report.created} /> },
    { label: "Category", render: (report) => <span className={styles.objectiveCell}>{report.category}</span> },
    { label: "Reporter", render: (report) => <span>{report.reporter}</span> },
    { label: "Reported account", render: (report) => <strong>{report.reportedAccount}</strong> },
    { label: "Priority", render: (report) => <StatusBadge status={report.priority} /> },
    { label: "Resolution", render: (report) => <StatusBadge status={report.status} /> },
  ];
  const detail = (report: ReportCase): DetailState => ({ title: report.caseId, eyebrow: "Synthetic moderation case", content: <><DetailList items={[{ label: "Category", value: report.category }, { label: "Reporter", value: report.reporter }, { label: "Reported account", value: report.reportedAccount }, { label: "Priority", value: <StatusBadge status={report.priority} /> }, { label: "Resolution", value: <StatusBadge status={report.status} /> }, { label: "Created", value: report.created }]} /><p className={styles.detailCopy}>{report.summary}</p><div className={styles.reviewHistory}><p className={styles.detailLabel}>Review history</p>{report.history.map((item) => <div key={item}><span className={styles.timelineDot} /><p>{item}</p></div>)}</div><DetailNote>No real moderation action has been performed. Resolution and review history are synthetic fixtures.</DetailNote></>, footer: <DemoDisabledButton>Resolve case (demo only)</DemoDisabledButton> });
  return <><ModuleHeading module={module} /><DirectoryView rows={REPORTS} columns={columns} stats={[{ label: "Open cases", value: REPORTS.filter((report) => report.status === "open").length, detail: "Synthetic queue", icon: "reports", tone: "terracotta" }, { label: "In review", value: REPORTS.filter((report) => report.status === "in review").length, detail: "No action taken", icon: "eye", tone: "sun" }, { label: "High priority", value: REPORTS.filter((report) => report.priority === "high").length, detail: "Synthetic priority", icon: "alert", tone: "terracotta" }, { label: "Resolved examples", value: REPORTS.filter((report) => report.status === "resolved" || report.status === "closed").length, detail: "Historical fixtures", icon: "check", tone: "green" }]} filters={[{ id: "category", label: "Category", options: [{ value: "all", label: "All categories" }, ...Array.from(new Set(REPORTS.map((report) => report.category))).map((category) => ({ value: category, label: category }))], matches: (report, value) => report.category === value }, { id: "priority", label: "Priority", options: [{ value: "all", label: "All priorities" }, { value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }], matches: (report, value) => report.priority === value }, { id: "status", label: "Resolution", options: [{ value: "all", label: "All resolutions" }, { value: "open", label: "Open" }, { value: "in review", label: "In review" }, { value: "resolved", label: "Resolved" }, { value: "closed", label: "Closed" }], matches: (report, value) => report.status === value }]} searchText={(report) => `${report.caseId} ${report.category} ${report.reporter} ${report.reportedAccount}`} searchPlaceholder="Search case, reporter or account…" directoryTitle="Report queue" detail={detail} onOpenDetail={onOpenDetail} extra={<DemoNote>Moderation is deliberately read-only in this preview. No report, account or content action is connected.</DemoNote>} /></>;
}

const ANALYTICS_RANGES: Record<string, { label: string; creator: number[]; brand: number[]; campaign: number[]; collaboration: number[]; agency: number[] }> = {
  "7": { label: "Last 7 days (demo)", creator: [22, 28, 25, 34, 38, 42, 46], brand: [18, 22, 20, 27, 30, 34, 36], campaign: [36, 44, 40, 55, 62, 58, 68], collaboration: [28, 32, 30, 40, 44, 48, 52], agency: [42, 46, 44, 52, 58, 62, 66] },
  "30": { label: "Last 30 days (demo)", creator: [30, 36, 42, 39, 48, 55, 62], brand: [24, 28, 32, 30, 38, 42, 48], campaign: [42, 50, 46, 58, 64, 72, 78], collaboration: [34, 40, 38, 46, 52, 58, 64], agency: [46, 52, 50, 58, 64, 70, 76] },
  "90": { label: "Last 90 days (demo)", creator: [18, 26, 32, 40, 48, 58, 68], brand: [16, 22, 28, 34, 40, 48, 56], campaign: [30, 38, 46, 54, 62, 70, 82], collaboration: [24, 32, 38, 46, 54, 62, 70], agency: [38, 44, 50, 58, 66, 74, 82] },
};

function AnalyticsModule({ module }: ModuleViewProps) {
  const [range, setRange] = useState("30");
  const data = ANALYTICS_RANGES[range];
  const labels = ["W1", "W2", "W3", "W4", "W5", "W6", "W7"];
  return <><ModuleHeading module={module} actions={<label className={styles.dateRange}><AdminIcon name="calendar" /><span>Date range</span><select aria-label="Analytics date range (demo)" value={range} onChange={(event) => setRange(event.target.value)}>{Object.entries(ANALYTICS_RANGES).map(([value, item]) => <option value={value} key={value}>{item.label}</option>)}</select></label>} /><DemoNote>All charts use synthetic rollups. The date-range selector changes only this local visual demonstration.</DemoNote><div className={styles.statsGrid}>{[{ label: "Marketplace reach", value: "2.4M", detail: "Synthetic impressions", icon: "analytics" as IconName, tone: "green" as const }, { label: "Creator growth", value: "+18%", detail: "Demo period change", icon: "creators" as IconName }, { label: "Brand growth", value: "+12%", detail: "Demo period change", icon: "brands" as IconName, tone: "sun" as const }, { label: "Collaboration volume", value: "64", detail: "Synthetic collaborations", icon: "deals" as IconName, tone: "terracotta" as const }].map((stat) => <StatCard key={stat.label} {...stat} />)}</div><div className={styles.twoColumnGrid}><SectionCard title="Marketplace overview" description={`${data.label} · synthetic activity`}><ActivityBars values={data.campaign} labels={labels} label={`Synthetic campaign trend for ${data.label}`} /></SectionCard><SectionCard title="Campaign trends" description="Synthetic campaign reach by period."><TrendChart values={data.campaign} labels={labels} label="Synthetic campaign reach trend" /></SectionCard><SectionCard title="Creator growth" description="Synthetic creator adoption."><TrendChart values={data.creator} labels={labels} label="Synthetic creator growth trend" /></SectionCard><SectionCard title="Brand growth" description="Synthetic brand adoption."><TrendChart values={data.brand} labels={labels} label="Synthetic brand growth trend" /></SectionCard><SectionCard title="Collaboration trends" description="Synthetic deal progression."><TrendChart values={data.collaboration} labels={labels} label="Synthetic collaboration trend" /></SectionCard><SectionCard title="Agency performance" description="Synthetic delivery indicators."><div className={styles.agencyMetrics}>{[["On-time delivery", "92%"], ["Active projects", "4"], ["Team utilisation", "76%"]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}<TrendChart values={data.agency} labels={labels} label="Synthetic agency performance trend" /></div></SectionCard></div></>;
}

function RolesModule({ module }: ModuleViewProps) {
  const [tab, setTab] = useState("roles");
  const [selectedRole, setSelectedRole] = useState("super-admin");
  const role = ROLES.find((item) => item.id === selectedRole) ?? ROLES[0];
  return <><ModuleHeading module={module} /><DemoNote>Proposed role structure only. This preview does not connect identity, assign roles or change permissions.</DemoNote><div className={styles.moduleTabs}><Tabs label="Role structure views" active={tab} onChange={setTab} items={[{ id: "roles", label: "Role overview" }, { id: "matrix", label: "Permission matrix" }]} /></div>{tab === "roles" ? <><div className={styles.roleGrid}>{ROLES.map((item) => <button type="button" key={item.id} className={selectedRole === item.id ? styles.roleCardSelected : ""} onClick={() => setSelectedRole(item.id)}><div><AdminIcon name={item.id === "auditor" ? "eye" : item.id === "super-admin" ? "shield" : "user"} /><StatusBadge status={item.access} /></div><h3>{item.name}</h3><p>{item.description}</p><span>{item.access}<AdminIcon name="arrow" /></span></button>)}</div><SectionCard title={`${role.name} detail`} description="Proposed access-level comparison."><div className={styles.roleDetail}><div><p className={styles.eyebrow}>ACCESS LEVEL</p><h3>{role.access}</h3><p>{role.description}</p></div><div><p className={styles.detailLabel}>Proposed permissions</p><ul className={styles.permissionList}>{role.permissions.map((permission) => <li key={permission}><AdminIcon name="check" />{permission}</li>)}</ul></div></div><DemoDisabledButton>Change role assignment (not connected)</DemoDisabledButton></SectionCard></> : <SectionCard title="Proposed permission matrix" description="A read-only comparison of access levels; no permission is being changed."><div className={styles.tableScroll}><table className={styles.dataTable}><thead><tr><th>Permission</th>{ROLES.map((item) => <th key={item.id}>{item.name}</th>)}</tr></thead><tbody>{PERMISSION_MATRIX.map((permission) => <tr key={permission.permission}><td><strong>{permission.permission}</strong></td>{ROLES.map((item) => <td key={item.id}>{(permission.roles as readonly string[]).includes(item.id) ? <span className={styles.permissionYes}><AdminIcon name="check" />Allowed</span> : <span className={styles.permissionNo}>—</span>}</td>)}</tr>)}</tbody></table></div><DemoNote>Read-only Auditor access is intentionally distinct from management roles. This matrix is illustrative only.</DemoNote></SectionCard>}</>;
}

function SecurityModule({ module, onOpenDetail }: ModuleViewProps) {
  const sessionDetail = (session: (typeof SECURITY_SESSIONS)[number]): DetailState => ({ title: session.device, eyebrow: "Synthetic session example", content: <><DetailList items={[{ label: "Session", value: session.id }, { label: "Location", value: session.location }, { label: "Last active", value: session.lastActive }, { label: "Status", value: <StatusBadge status={session.status} /> }]} /><DetailNote>This is a fictional session row. It does not represent a real administrator, device or active login.</DetailNote></>, footer: <DemoDisabledButton>Revoke session (demo only)</DemoDisabledButton> });
  return <><ModuleHeading module={module} /><div className={styles.securityBanner}><AdminIcon name="shield" /><div><strong>Proposed UI · not verified security configuration</strong><p>No MFA, session, password or recovery feature is activated or tested by this screen. Secure admin authentication remains unchanged.</p></div><StatusBadge status="not verified" /></div><div className={styles.twoColumnGrid}><SectionCard title="MFA status" description="Proposed security overview."><div className={styles.securityMetric}><StatusBadge status="not verified" /><strong>Not verified</strong><p>No live MFA factor or assurance level is shown.</p></div><DemoDisabledButton>Configure MFA (demo only)</DemoDisabledButton></SectionCard><SectionCard title="Password security" description="Proposed settings, not a live configuration."><div className={styles.securityMetric}><StatusBadge status="proposed" /><strong>Policy preview</strong><p>Password and recovery controls are illustrative only.</p></div><DemoDisabledButton>Change password policy (demo only)</DemoDisabledButton></SectionCard><SectionCard title="Active devices & admin sessions" description="Synthetic session examples only."><div className={styles.sessionList}>{SECURITY_SESSIONS.map((session) => <button type="button" key={session.id} onClick={() => onOpenDetail(sessionDetail(session))}><span className={styles.deviceIcon}><AdminIcon name="lock" /></span><span><strong>{session.device}</strong><small>{session.lastActive}</small></span><StatusBadge status={session.status} /><AdminIcon name="chevron" /></button>)}</div></SectionCard><SectionCard title="Recovery controls & login activity" description="Proposed controls and synthetic activity."><div className={styles.securityMetric}><StatusBadge status="proposed" /><strong>Recovery preview</strong><p>Recovery codes never grant access in this demonstration.</p></div><div className={styles.loginActivity}><div><AdminIcon name="clock" /><span><strong>Synthetic login activity</strong><p>Demo laptop · 12 Dec 2026 · 11:30</p></span></div><div><AdminIcon name="location" /><span><strong>Synthetic location</strong><p>No real device or IP address is shown.</p></span></div></div><DemoDisabledButton>Manage recovery (demo only)</DemoDisabledButton></SectionCard></div><DemoNote>Do not interpret any indicator on this screen as a verified security configuration or a live session.</DemoNote></>;
}

function AuditModule({ module, onOpenDetail }: ModuleViewProps) {
  const columns: DataColumn<AuditEvent>[] = [
    { label: "Timestamp", render: (event) => <span className={styles.cellMeta}>{event.timestamp}</span> },
    { label: "Admin identity", render: (event) => <RecordName name={event.admin} meta="Synthetic actor" /> },
    { label: "Category", render: (event) => <span className={styles.rolePill}>{event.category}</span> },
    { label: "Event", render: (event) => <strong>{event.event}</strong> },
    { label: "Target resource", render: (event) => <span className={styles.objectiveCell}>{event.target}</span> },
    { label: "Event status", render: (event) => <StatusBadge status={event.status} /> },
  ];
  const detail = (event: AuditEvent): DetailState => ({ title: event.event, eyebrow: "Synthetic audit event", content: <><DetailList items={[{ label: "Timestamp", value: event.timestamp }, { label: "Admin identity", value: event.admin }, { label: "Event category", value: event.category }, { label: "Target resource", value: event.target }, { label: "Event status", value: <StatusBadge status={event.status} /> }]} /><DetailNote>This event is a deterministic fixture. It is not a real audit record and does not prove an administrative action occurred.</DetailNote></> });
  return <><ModuleHeading module={module} /><DirectoryView rows={AUDIT_EVENTS} columns={columns} stats={[{ label: "Demo events", value: AUDIT_EVENTS.length, detail: "Synthetic timeline", icon: "audit", tone: "green" }, { label: "Admin actors", value: new Set(AUDIT_EVENTS.map((event) => event.admin)).size, detail: "Fixture identities", icon: "users" }, { label: "Event categories", value: new Set(AUDIT_EVENTS.map((event) => event.category)).size, detail: "Synthetic categories", icon: "filter", tone: "sun" }, { label: "Live audit stream", value: "Off", detail: "Demo only", icon: "lock", tone: "terracotta" }]} filters={[{ id: "category", label: "Category", options: [{ value: "all", label: "All categories" }, ...Array.from(new Set(AUDIT_EVENTS.map((event) => event.category))).map((category) => ({ value: category, label: category }))], matches: (event, value) => event.category === value }, { id: "status", label: "Status", options: [{ value: "all", label: "All statuses" }, { value: "synthetic", label: "Synthetic" }], matches: (event, value) => event.status === value }]} searchText={(event) => `${event.timestamp} ${event.admin} ${event.category} ${event.event} ${event.target}`} searchPlaceholder="Search actor, event or target…" directoryTitle="Audit activity timeline" detail={detail} onOpenDetail={onOpenDetail} extra={<DemoNote>These events are synthetic and read-only. No real audit log is connected or modified.</DemoNote>} /></>;
}

function NotificationsModule({ module, onOpenDetail }: ModuleViewProps) {
  const [tab, setTab] = useState("activity");
  const [preferences, setPreferences] = useState({ email: true, whatsapp: false, weekly: true });
  const notificationDetail = (notification: NotificationItem): DetailState => ({ title: notification.title, eyebrow: "Synthetic notification", content: <><DetailList items={[{ label: "Category", value: notification.category }, { label: "Recipient", value: notification.recipient }, { label: "Delivery status", value: <StatusBadge status={notification.status} /> }, { label: "Created", value: notification.created }, { label: "Delivery", value: notification.delivery }]} /><DetailNote>No email, WhatsApp message or other notification has been sent.</DetailNote></>, footer: <DemoDisabledButton>Send test notification (not connected)</DemoDisabledButton> });
  const columns: DataColumn<NotificationItem>[] = [
    { label: "Notification", render: (notification) => <RecordName name={notification.title} meta={notification.category} /> },
    { label: "Recipient", render: (notification) => <span className={styles.objectiveCell}>{notification.recipient}</span> },
    { label: "Created", render: (notification) => <span className={styles.cellMeta}>{notification.created}</span> },
    { label: "Delivery", render: (notification) => <StatusBadge status={notification.status} /> },
  ];
  return <><ModuleHeading module={module} /><DemoNote>Notification delivery is simulated. No emails, WhatsApp messages or other notifications are sent.</DemoNote><div className={styles.statsGrid}>{[{ label: "Demo notifications", value: NOTIFICATIONS.length, detail: "Synthetic activity", icon: "notifications" as IconName, tone: "green" as const }, { label: "Queued examples", value: NOTIFICATIONS.filter((item) => item.status === "queued").length, detail: "Not sent", icon: "clock" as IconName, tone: "sun" as const }, { label: "Delivery examples", value: NOTIFICATIONS.filter((item) => item.status === "delivered").length, detail: "Simulated delivery", icon: "mail" as IconName }, { label: "Failed examples", value: NOTIFICATIONS.filter((item) => item.status === "failed").length, detail: "Simulated failure", icon: "alert" as IconName, tone: "terracotta" as const }].map((stat) => <StatCard key={stat.label} {...stat} />)}</div><div className={styles.moduleTabs}><Tabs label="Notification views" active={tab} onChange={setTab} items={[{ id: "activity", label: "Sample activity" }, { id: "delivery", label: "Delivery history" }, { id: "preferences", label: "Preferences" }]} /></div><div role="tabpanel" aria-label={tab}>{tab === "activity" && <SectionCard title="Sample activity" description="Local notification fixtures only."><DataTable columns={columns} rows={NOTIFICATIONS.slice(0, 3)} onView={(notification) => onOpenDetail(notificationDetail(notification))} /></SectionCard>}{tab === "delivery" && <SectionCard title="Delivery history" description="Simulated delivery states, not a real sending log."><DataTable columns={columns} rows={NOTIFICATIONS} onView={(notification) => onOpenDetail(notificationDetail(notification))} /></SectionCard>}{tab === "preferences" && <SectionCard title="Notification preferences" description="Local controls for the demonstration interface."><div className={styles.preferenceList}>{([{ key: "email" as const, label: "Email updates", description: "Show an email preference toggle in this demo" }, { key: "whatsapp" as const, label: "WhatsApp updates", description: "Show a WhatsApp preference toggle in this demo" }, { key: "weekly" as const, label: "Weekly digest", description: "Show a digest preference toggle in this demo" }]).map((preference) => <label key={preference.key}><span><strong>{preference.label}</strong><small>{preference.description}</small></span><input type="checkbox" checked={preferences[preference.key]} onChange={(event) => setPreferences((current) => ({ ...current, [preference.key]: event.target.checked }))} /></label>)}</div><DemoDisabledButton>Save preferences (demo only)</DemoDisabledButton><DemoNote>Preference changes remain in local component state and are discarded when the preview is reset.</DemoNote></SectionCard>}</div></>;
}

function SettingsModule({ module }: ModuleViewProps) {
  const [tab, setTab] = useState("general");
  const [draft, setDraft] = useState<Record<string, string>>({ platformName: "YaarLink Demo", supportEmail: "ops@example.com", brandName: "YaarLink Demo", brandColor: "Terracotta", digest: "Weekly", region: "India", timezone: "Asia/Kolkata", currency: "INR", retention: "30 days", maintenance: "Off (demo)" });
  const update = (key: string, value: string) => setDraft((current) => ({ ...current, [key]: value }));
  const tabs = [{ id: "general", label: "General" }, { id: "branding", label: "Branding" }, { id: "marketplace", label: "Marketplace" }, { id: "communication", label: "Communication" }, { id: "regional", label: "Regional" }, { id: "operational", label: "Operational" }];
  const field = (key: string, label: string, options?: string[]) => <label className={styles.formField}><span>{label}</span>{options ? <select value={draft[key] ?? ""} onChange={(event) => update(key, event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select> : <input value={draft[key] ?? ""} onChange={(event) => update(key, event.target.value)} />}</label>;
  return <><ModuleHeading module={module} /><DemoNote>Settings are a local interface demonstration only. No platform configuration is saved.</DemoNote><div className={styles.moduleTabs}><Tabs label="Settings sections" active={tab} onChange={setTab} items={tabs} /></div><div role="tabpanel" aria-label={tab}>{tab === "general" && <SectionCard title="General platform settings" description="Synthetic general configuration."><div className={styles.formGrid}>{field("platformName", "Platform name")}{field("supportEmail", "Support email")}{field("currency", "Default currency", ["INR", "USD", "EUR"])}</div><DemoDisabledButton>Save general settings (demo only)</DemoDisabledButton></SectionCard>}{tab === "branding" && <SectionCard title="Branding" description="Synthetic brand preferences; no assets are uploaded."><div className={styles.brandingPreview}><span className={styles.brandingMark}>Y</span><div><strong>YaarLink Demo</strong><p>Paper · Cream · Ink · Leaf · Terracotta · Sun</p></div></div><div className={styles.formGrid}>{field("brandName", "Display name")}{field("brandColor", "Accent colour", ["Terracotta", "Leaf green", "Ink"])}</div><DemoDisabledButton>Save branding (demo only)</DemoDisabledButton></SectionCard>}{tab === "marketplace" && <SectionCard title="Marketplace preferences" description="Synthetic marketplace operating preferences."><div className={styles.preferenceList}><label><span><strong>Demo review queue</strong><small>Show a local review queue preference</small></span><input type="checkbox" defaultChecked /></label><label><span><strong>Synthetic campaign briefs</strong><small>Show a local campaign preference</small></span><input type="checkbox" defaultChecked /></label></div><DemoDisabledButton>Save marketplace settings (demo only)</DemoDisabledButton></SectionCard>}{tab === "communication" && <SectionCard title="Communication preferences" description="No message provider is connected."><div className={styles.formGrid}>{field("supportEmail", "Support inbox")}{field("digest", "Digest frequency", ["Daily", "Weekly", "Monthly"])}</div><DemoDisabledButton>Save communication settings (demo only)</DemoDisabledButton></SectionCard>}{tab === "regional" && <SectionCard title="Regional settings" description="Synthetic regional preferences."><div className={styles.formGrid}>{field("region", "Country / region", ["India", "United Arab Emirates", "Singapore"])}{field("timezone", "Timezone", ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore"])}{field("currency", "Currency", ["INR", "AED", "SGD"])}</div><DemoDisabledButton>Save regional settings (demo only)</DemoDisabledButton></SectionCard>}{tab === "operational" && <SectionCard title="Operational preferences" description="Synthetic operational controls."><div className={styles.formGrid}>{field("retention", "Demo data retention", ["30 days", "60 days", "90 days"])}{field("maintenance", "Maintenance mode", ["Off (demo)", "On (demo)"])}</div><DemoDisabledButton>Save operational settings (demo only)</DemoDisabledButton></SectionCard>}</div><DemoNote>Form values are local draft state. The save controls are intentionally disabled.</DemoNote></>;
}

function HealthModule({ module, onNotice }: ModuleViewProps) {
  return <><ModuleHeading module={module} actions={<button type="button" className={styles.buttonSecondary} onClick={() => onNotice("Simulated health snapshot refreshed locally. No real health check was performed.")}><AdminIcon name="refresh" />Run simulated check</button>} /><div className={styles.healthBanner}><AdminIcon name="alert" /><div><strong>All health indicators are simulated</strong><p>No application, database, API, authentication, email or worker health check has been performed.</p></div><StatusBadge status="demo" /></div><div className={styles.statsGrid}>{[{ label: "Simulated services", value: HEALTH_SERVICES.length, detail: "Local fixture", icon: "health" as IconName, tone: "green" as const }, { label: "Simulated warnings", value: 1, detail: "Email service example", icon: "alert" as IconName, tone: "sun" as const }, { label: "Real checks run", value: 0, detail: "No infrastructure access", icon: "database" as IconName, tone: "terracotta" as const }].map((stat) => <StatCard key={stat.label} {...stat} />)}</div><div className={styles.healthGrid}>{HEALTH_SERVICES.map((service) => <SectionCard key={service.name} title={service.name} description={service.category}><div className={styles.healthService}><StatusBadge status={service.status} /><p>{service.detail}</p><span>Synthetic snapshot · 12 Dec 2026</span></div></SectionCard>)}</div><div className={styles.twoColumnGrid}><SectionCard title="Errors & warnings" description="Simulated overview only."><div className={styles.alertList}><div><AdminIcon name="alert" /><span><strong>Simulated email warning</strong><p>No email provider was contacted.</p></span><StatusBadge status="warning" /></div><div><AdminIcon name="check" /><span><strong>No real errors detected</strong><p>This is not a live error scan.</p></span><StatusBadge status="demo" /></div></div></SectionCard><SectionCard title="Maintenance mode" description="Interface preview only; infrastructure is untouched."><div className={styles.maintenanceControl}><div><strong>Maintenance mode</strong><p>Simulated control · currently off</p></div><button type="button" disabled role="switch" aria-checked="false" aria-label="Maintenance mode (unavailable in demo)"><span /></button></div><DemoDisabledButton>Change maintenance mode (demo only)</DemoDisabledButton></SectionCard></div><DemoNote>System Health is a visual demonstration. It does not inspect or modify infrastructure, credentials, queues or services.</DemoNote></>;
}

export function AdminModuleView(props: ModuleViewProps) {
  switch (props.module.id) {
    case "overview": return <OverviewModule {...props} />;
    case "creators": return <CreatorsModule {...props} />;
    case "campaigns": return <CampaignsModule {...props} />;
    case "deals": return <DealsModule {...props} />;
    case "brands": return <BrandsModule {...props} />;
    case "agency": return <AgencyModule {...props} />;
    case "users": return <UsersModule {...props} />;
    case "reports": return <ReportsModule {...props} />;
    case "analytics": return <AnalyticsModule {...props} />;
    case "roles": return <RolesModule {...props} />;
    case "security": return <SecurityModule {...props} />;
    case "audit": return <AuditModule {...props} />;
    case "notifications": return <NotificationsModule {...props} />;
    case "settings": return <SettingsModule {...props} />;
    case "health": return <HealthModule {...props} />;
  }
}
