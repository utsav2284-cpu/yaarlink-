"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { BrandMark } from "@/frontend/components/Logo";
import {
  ADMIN_MODULES,
  MODULE_GROUPS,
  NOTIFICATIONS,
  type AdminModuleDefinition,
  type AdminModuleId,
} from "./admin-preview-data";
import styles from "./admin-preview.module.css";

export type IconName =
  | "overview"
  | "creators"
  | "campaigns"
  | "deals"
  | "brands"
  | "agency"
  | "users"
  | "reports"
  | "analytics"
  | "roles"
  | "security"
  | "audit"
  | "notifications"
  | "settings"
  | "health"
  | "search"
  | "menu"
  | "close"
  | "chevron"
  | "arrow"
  | "check"
  | "clock"
  | "alert"
  | "info"
  | "database"
  | "mail"
  | "filter"
  | "refresh"
  | "eye"
  | "calendar"
  | "location"
  | "plus"
  | "download"
  | "more"
  | "external"
  | "shield"
  | "user"
  | "briefcase"
  | "chart"
  | "lock"
  | "bell"
  | "grid"
  | "sliders"
  | "sparkles";

const iconPaths: Record<IconName, ReactNode> = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  creators: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.4-4 2.4-6 6-6s5.6 2 6 6M16 5.5a3 3 0 0 1 0 5.8M17 14c2.8.5 4 2.5 4 6" /></>,
  campaigns: <><path d="m3 11 15-6v14L3 13v-2Z" /><path d="M11.5 11.5 13 21H7l-1.5-6M21 9v6" /></>,
  deals: <><path d="m8 12 3 3 5-6" /><path d="M4 5h16v14H4z" /><path d="M8 3v4M16 3v4" /></>,
  brands: <><path d="M4 21V8l8-5 8 5v13M8 21v-7h8v7M8 10h.01M16 10h.01" /></>,
  agency: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>,
  users: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.5-5 3.2-7 8-7s7.5 2 8 7M5 4l2 2M19 4l-2 2" /></>,
  reports: <><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h7M9 17h5M9 9h2" /></>,
  analytics: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /><path d="m3 7 5-4 6 5 6-6" /></>,
  roles: <><circle cx="12" cy="8" r="4" /><path d="M5 21c.5-5 3-7 7-7s6.5 2 7 7M4 4h16" /></>,
  security: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m8 12 3 3 5-6" /></>,
  audit: <><path d="M6 3h12v18H6zM9 7h6M9 11h6M9 15h4" /><path d="M3 7v14" /></>,
  notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" /></>,
  health: <><path d="M3 12h4l2-6 4 12 2-6h6" /><path d="M12 3a9 9 0 1 0 9 9" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  arrow: <><path d="M4 12h16m-6-6 6 6-6 6" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  alert: <><path d="M12 3 2 21h20z" /><path d="M12 9v5M12 17h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  database: <><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  filter: <path d="M3 5h18l-7 8v6l-4 2v-8z" />,
  refresh: <><path d="M20 11a8 8 0 1 0-2 6" /><path d="M20 4v7h-7" /></>,
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
  location: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 20h16" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6H5V6h6" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="M12 8v5M12 16h.01" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.5-5 3.2-7 8-7s7.5 2 8 7" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  sliders: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" fill="currentColor" /><circle cx="15" cy="12" r="2" fill="currentColor" /><circle cx="7" cy="18" r="2" fill="currentColor" /></>,
  sparkles: <><path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z" /><path d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14ZM5 14l.7 1.8L7.5 16.5l-1.8.7L5 19l-.7-1.8-1.8-.7 1.8-.7L5 14Z" /></>,
};

export function AdminIcon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${styles.icon} ${className}`}
    >
      {iconPaths[name]}
    </svg>
  );
}

export const MODULE_ICONS: Record<AdminModuleId, IconName> = {
  overview: "overview",
  creators: "creators",
  campaigns: "campaigns",
  deals: "deals",
  brands: "brands",
  agency: "agency",
  users: "users",
  reports: "reports",
  analytics: "analytics",
  roles: "roles",
  security: "security",
  audit: "audit",
  notifications: "notifications",
  settings: "settings",
  health: "health",
};

export function AdminLayout({ sidebar, header, children, sidebarCollapsed = false }: { sidebar: ReactNode; header: ReactNode; children: ReactNode; sidebarCollapsed?: boolean }) {
  return (
    <div className={styles.adminPreview} data-admin-preview="true">
      <div className={styles.adminAmbient} aria-hidden="true"><span /><span /><span /></div>
      <div className={`${styles.adminShell} ${sidebarCollapsed ? styles.shellCollapsed : ""}`}>
        {sidebar}
        <div className={styles.adminBody}>
          {header}
          <div className={styles.adminContent}>{children}</div>
        </div>
      </div>
    </div>
  );
}

export function AdminSidebar({
  modules,
  activeModule,
  onNavigate,
  open,
  onClose,
  collapsed = false,
  onToggleCollapse,
}: {
  modules: AdminModuleDefinition[];
  activeModule: AdminModuleId;
  onNavigate: (id: AdminModuleId) => void;
  open: boolean;
  onClose: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  return (
    <>
      {open && <button type="button" className={styles.sidebarBackdrop} aria-label="Close admin navigation" onClick={onClose} />}
      <aside id="admin-preview-navigation" className={`${styles.sidebar} ${open ? styles.sidebarOpen : ""} ${collapsed ? styles.sidebarCollapsed : ""}`} aria-label="Admin preview navigation">
        <div className={styles.sidebarGlow} aria-hidden="true" />
        <div className={styles.sidebarTop}>
          <div className={styles.brandLockup}>
            <BrandMark className={styles.brandMark} />
            <div className={styles.brandText}>
              <div className={styles.brandName}>yaar<span>link</span></div>
              <div className={styles.brandSubtitle}>operations / admin</div>
            </div>
          </div>
          <div className={styles.sidebarTopActions}>
            {onToggleCollapse && <button type="button" className={styles.sidebarCollapse} onClick={onToggleCollapse} aria-label={collapsed ? "Expand admin navigation" : "Collapse admin navigation"} aria-expanded={!collapsed} title={collapsed ? "Expand navigation" : "Collapse navigation"}><AdminIcon name="chevron" /></button>}
            <button type="button" className={styles.sidebarClose} onClick={onClose} aria-label="Close admin navigation">
              <AdminIcon name="close" />
            </button>
          </div>
        </div>
        <div className={styles.workspaceLabel}><span className={styles.liveDot} /><span>SYNTHETIC WORKSPACE</span></div>
        <nav className={styles.sidebarNav} aria-label="Admin modules">
          {MODULE_GROUPS.map((group) => (
            <div className={styles.navGroup} key={group}>
              <p className={styles.navGroupLabel}>{group}</p>
              <div className={styles.navItems}>
                {modules.filter((module) => module.group === group).map((module) => {
                  const active = module.id === activeModule;
                  return (
                    <button
                      type="button"
                      key={module.id}
                      className={`${styles.navItem} ${active ? styles.navItemActive : ""}`}
                      aria-label={module.label}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? module.label : undefined}
                      onClick={() => onNavigate(module.id)}
                    >
                      <span className={styles.navIcon}><AdminIcon name={MODULE_ICONS[module.id]} /></span>
                      <span className={styles.navLabel}>{module.label}</span>
                      {active && <span className={styles.navActiveDot} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <div className={styles.sidebarDemoIcon}><AdminIcon name="shield" /></div>
          <div className={styles.sidebarFooterCopy}>
            <strong>Demo boundary</strong>
            <p>Synthetic records only.<br />Production is not connected.</p>
          </div>
        </div>
      </aside>
    </>
  );
}

function usePopoverDismiss(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);
}

export function AdminHeader({
  module,
  onOpenNavigation,
  onReset,
  onNavigate,
  navigationOpen,
}: {
  module: AdminModuleDefinition;
  onOpenNavigation: () => void;
  onReset: () => void;
  onNavigate: (id: AdminModuleId) => void;
  navigationOpen: boolean;
}) {
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const searchResults = useMemo(() => normalizedQuery
    ? ADMIN_MODULES.filter((item) => `${item.label} ${item.group} ${item.description}`.toLowerCase().includes(normalizedQuery)).slice(0, 5)
    : [], [normalizedQuery]);
  usePopoverDismiss(notificationsOpen, () => setNotificationsOpen(false));
  usePopoverDismiss(profileOpen, () => setProfileOpen(false));

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const firstResult = searchResults[0];
    if (!firstResult) return;
    onNavigate(firstResult.id);
    setQuery("");
    setSearchOpen(false);
  };

  return (
    <header className={styles.adminHeader}>
      <div className={styles.headerLeft}>
        <button type="button" className={styles.mobileMenuButton} onClick={onOpenNavigation} aria-label="Open admin navigation" aria-expanded={navigationOpen} aria-controls="admin-preview-navigation">
          <AdminIcon name="menu" />
        </button>
        <div className={styles.breadcrumb}><span>YaarLink</span><AdminIcon name="chevron" /><span>Admin preview</span><AdminIcon name="chevron" /><strong>{module.label}</strong></div>
      </div>
      <div className={styles.headerActions}>
        <div className={styles.headerSearch} onKeyDown={(event) => { if (event.key === "Escape") setSearchOpen(false); }}>
          <form onSubmit={submitSearch} role="search">
            <AdminIcon name="search" />
            <input
              type="text"
              role="combobox"
              aria-label="Search admin workspaces"
              aria-autocomplete="list"
              aria-expanded={searchOpen && normalizedQuery.length > 0}
              aria-controls="admin-workspace-search-results"
              placeholder="Jump to a workspace…"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }}
            />
            <kbd>↵</kbd>
          </form>
          {searchOpen && normalizedQuery && <div id="admin-workspace-search-results" className={styles.workspaceSearchResults} role="listbox" aria-label="Workspace search results">
            {searchResults.length ? searchResults.map((result) => <button type="button" role="option" aria-selected="false" key={result.id} onClick={() => { onNavigate(result.id); setQuery(""); setSearchOpen(false); }}><span className={styles.searchResultIcon}><AdminIcon name={MODULE_ICONS[result.id]} /></span><span><strong>{result.label}</strong><small>{result.group} · synthetic workspace</small></span><AdminIcon name="arrow" /></button>) : <p>No workspace matches “{query}”.</p>}
          </div>}
        </div>
        <span className={styles.headerDemoBadge}><span className={styles.liveDot} /> Demo only</span>
        <div className={styles.headerPopoverWrap}>
          <button type="button" className={styles.headerIconButton} aria-label="Open notifications" aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen((current) => !current); setProfileOpen(false); setSearchOpen(false); }}><AdminIcon name="bell" /><span className={styles.notificationCount}>3</span></button>
          <NotificationPanel open={notificationsOpen} onClose={() => setNotificationsOpen(false)} onNavigate={onNavigate} />
        </div>
        <button type="button" className={styles.headerReset} onClick={onReset} aria-label="Reset demo"><AdminIcon name="refresh" /><span>Reset demo</span></button>
        <div className={styles.headerPopoverWrap}>
          <button type="button" className={styles.operatorAvatar} aria-label="Open profile menu" aria-expanded={profileOpen} onClick={() => { setProfileOpen((current) => !current); setNotificationsOpen(false); setSearchOpen(false); }}>OP</button>
          <ProfileMenu open={profileOpen} onClose={() => setProfileOpen(false)} onReset={() => { setProfileOpen(false); onReset(); }} />
        </div>
      </div>
    </header>
  );
}

export function NotificationPanel({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (id: AdminModuleId) => void }) {
  if (!open) return null;
  return (
    <aside className={styles.notificationPanel} role="dialog" aria-label="Synthetic notifications">
      <div className={styles.popoverHeader}><div><p className={styles.eyebrow}>Local inbox</p><h2>Notifications</h2></div><span>3 demo</span></div>
      <div className={styles.notificationPreviewList}>{NOTIFICATIONS.slice(0, 3).map((notification) => <div key={notification.id}><span className={styles.notificationPreviewIcon}><AdminIcon name={notification.category === "Security" ? "shield" : notification.category === "Agency" ? "agency" : "bell"} /></span><div><strong>{notification.title}</strong><small>{notification.created} · {notification.delivery}</small></div><StatusBadge status={notification.status} /></div>)}</div>
      <button type="button" className={styles.popoverAction} onClick={() => { onNavigate("notifications"); onClose(); }}>Open notification centre<AdminIcon name="arrow" /></button>
      <p className={styles.popoverFootnote}>Synthetic activity only. No messages are sent.</p>
    </aside>
  );
}

export function ProfileMenu({ open, onClose, onReset }: { open: boolean; onClose: () => void; onReset: () => void }) {
  if (!open) return null;
  return (
    <div className={styles.profileMenu} role="menu" aria-label="Synthetic operator menu">
      <div className={styles.profileMenuIdentity}><span className={styles.profileMenuAvatar}>MD</span><div><strong>Meera Demo</strong><small>Preview operator · synthetic</small></div></div>
      <div className={styles.profileMenuMeta}><AdminIcon name="shield" /><span>Local session only<br /><small>No live admin identity is connected.</small></span></div>
      <button type="button" role="menuitem" onClick={onReset}><AdminIcon name="refresh" />Reset demo workspace</button>
      <button type="button" role="menuitem" disabled><AdminIcon name="settings" />Account settings <span>demo only</span></button>
      <button type="button" role="menuitem" onClick={onClose}><AdminIcon name="close" />Close menu</button>
    </div>
  );
}

export function DemoModeBanner() {
  return (
    <aside className={styles.demoBanner} aria-label="Demo mode notice">
      <div className={styles.demoBannerIcon}><AdminIcon name="eye" /></div>
      <div>
        <strong>Demo mode · synthetic data only</strong>
        <p>These screens are local UI demonstrations. No live records, messages, permissions, settings or security actions are connected.</p>
      </div>
      <span className={styles.demoBannerTag}>NOT PRODUCTION</span>
    </aside>
  );
}

export function PageHeading({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <div className={styles.pageHeading}>
      <div>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1>{title}</h1>
        <p className={styles.pageDescription}>{description}</p>
      </div>
      {actions && <div className={styles.pageActions}>{actions}</div>}
    </div>
  );
}

export function SectionCard({ title, description, action, children, className = "" }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  const titleId = useId();
  return (
    <section className={`${styles.sectionCard} ${className}`} aria-labelledby={titleId}>
      <div className={styles.sectionHeader}>
        <div><h2 id={titleId}>{title}</h2>{description && <p>{description}</p>}</div>
        {action && <div className={styles.sectionAction}>{action}</div>}
      </div>
      {children}
    </section>
  );
}

export type StatTone = "default" | "green" | "terracotta" | "sun" | "muted";

export function AnimatedStatCard({ label, value, detail, icon, tone = "default", spark }: { label: string; value: string | number; detail?: string; icon?: IconName; tone?: StatTone; spark?: number[] }) {
  const numericValue = typeof value === "number" ? value : null;
  const [displayValue, setDisplayValue] = useState<string | number>(value);
  useEffect(() => {
    if (numericValue === null) return;
    let frame = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame = requestAnimationFrame(() => setDisplayValue(numericValue));
      return () => cancelAnimationFrame(frame);
    }
    let startedAt = 0;
    const tick = (now: number) => {
      if (!startedAt) startedAt = now;
      const progress = Math.min((now - startedAt) / 650, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(numericValue * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame((now) => {
      startedAt = now;
      setDisplayValue(0);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [numericValue, value]);
  const trend = spark ?? (tone === "terracotta" ? [18, 26, 22, 38, 44, 52] : tone === "sun" ? [24, 20, 32, 36, 42, 48] : [20, 28, 25, 36, 42, 50]);
  const points = trend.map((point, index) => `${index * 20},${34 - point * 0.45}`).join(" ");
  return (
    <article className={`${styles.statCard} ${styles[`stat-${tone}`]}`} style={{ "--stat-index": 0 } as CSSProperties} aria-label={`${label}: ${value}`}>
      <div className={styles.statTop}><span>{label}</span>{icon && <span className={styles.statIcon}><AdminIcon name={icon} /></span>}</div>
      <div className={styles.statValueRow}><strong>{typeof displayValue === "number" ? displayValue.toLocaleString("en-IN") : displayValue}</strong><span className={styles.statTrend} aria-hidden="true"><svg viewBox="0 0 100 36" preserveAspectRatio="none"><polyline points={points} /></svg></span></div>
      {detail && <p>{detail}</p>}
      <span className={styles.statCorner} aria-hidden="true" />
    </article>
  );
}

export function StatCard(props: { label: string; value: string | number; detail?: string; icon?: IconName; tone?: StatTone }) {
  return <AnimatedStatCard {...props} />;
}

export function FloatingVisual() {
  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.innerWidth < 768) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    event.currentTarget.style.setProperty("--tilt-x", `${(-y * 7).toFixed(2)}deg`);
    event.currentTarget.style.setProperty("--tilt-y", `${(x * 9).toFixed(2)}deg`);
  };
  const resetTilt = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty("--tilt-x", "0deg");
    event.currentTarget.style.setProperty("--tilt-y", "0deg");
  };
  return (
    <div className={styles.floatingVisual} role="img" aria-label="Synthetic YaarLink ecosystem connecting creators, brands, campaigns and collaborations" onPointerMove={handlePointerMove} onPointerLeave={resetTilt}>
      <div className={styles.visualScene} aria-hidden="true">
        <svg viewBox="0 0 520 360" className={styles.ecosystemSvg}>
          <defs><radialGradient id="admin-orbit-glow"><stop offset="0%" stopColor="#ffc53d" stopOpacity=".32" /><stop offset="100%" stopColor="#ffc53d" stopOpacity="0" /></radialGradient></defs>
          <circle cx="260" cy="180" r="154" fill="url(#admin-orbit-glow)" />
          <ellipse cx="260" cy="180" rx="190" ry="105" className={styles.orbitLine} transform="rotate(-18 260 180)" />
          <ellipse cx="260" cy="180" rx="145" ry="145" className={styles.orbitLine} transform="rotate(24 260 180)" />
          <path d="M260 180 102 102M260 180 414 102M260 180 112 274M260 180 414 274" className={styles.connectionLine} />
          <circle cx="102" cy="102" r="9" className={styles.nodeSun} /><circle cx="414" cy="102" r="9" className={styles.nodeTerracotta} /><circle cx="112" cy="274" r="9" className={styles.nodePaper} /><circle cx="414" cy="274" r="9" className={styles.nodeSun} />
          <circle cx="260" cy="180" r="54" className={styles.coreOrbit} /><circle cx="260" cy="180" r="38" className={styles.coreOrbitInner} />
        </svg>
        <span className={styles.visualCore}><BrandMark className={styles.visualBrandMark} /><strong>yaarlink</strong><small>ecosystem</small></span>
        <span className={`${styles.floatCard} ${styles.floatCardCreator}`}><span><AdminIcon name="creators" /></span><div><strong>Creators</strong><small>8 synthetic profiles</small></div></span>
        <span className={`${styles.floatCard} ${styles.floatCardBrand}`}><span><AdminIcon name="brands" /></span><div><strong>Brands</strong><small>6 demo partners</small></div></span>
        <span className={`${styles.floatCard} ${styles.floatCardCampaign}`}><span><AdminIcon name="campaigns" /></span><div><strong>Campaigns</strong><small>6 live briefs</small></div></span>
        <span className={`${styles.floatCard} ${styles.floatCardDeal}`}><span><AdminIcon name="deals" /></span><div><strong>Deals</strong><small>7-stage pipeline</small></div></span>
      </div>
    </div>
  );
}

export function DashboardHero({ onNavigate }: { onNavigate: (id: AdminModuleId) => void }) {
  return (
    <section className={styles.dashboardHero} aria-labelledby="dashboard-hero-title">
      <div className={styles.heroCopy}>
        <p className={styles.heroEyebrow}><AdminIcon name="sparkles" /> YaarLink / operations studio</p>
        <h1 id="dashboard-hero-title">Operations overview</h1>
        <p className={styles.heroStatement}>Every connection, <span>in motion.</span></p>
        <p className={styles.heroDescription}>Welcome back to a warmer, clearer view of your marketplace. Follow the people, campaigns and collaborations moving your synthetic workspace forward.</p>
        <div className={styles.heroActions}><button type="button" className={styles.buttonSun} onClick={() => onNavigate("creators")}>Explore creators<AdminIcon name="arrow" /></button><button type="button" className={styles.buttonGhost} onClick={() => onNavigate("deals")}>View deal pipeline<AdminIcon name="arrow" /></button></div>
        <div className={styles.heroMeta}><span><i className={styles.liveDot} />15 synthetic modules</span><span>Local workspace · no live data</span></div>
      </div>
      <FloatingVisual />
      <div className={styles.heroFooter}><span><AdminIcon name="sparkles" /> Designed for human operations</span><span>Paper · Leaf · Sun · Terracotta</span></div>
    </section>
  );
}

function statusClass(status: string) {
  const value = status.toLowerCase();
  if (["active", "live", "verified", "completed", "operational", "ready", "approved", "on track", "delivered", "submitted", "synthetic healthy"].includes(value)) return styles.badgeGreen;
  if (["pending", "review", "in review", "negotiation", "draft", "warning", "attention", "queued", "prospect", "in progress", "changes requested"].includes(value)) return styles.badgeAmber;
  if (["flagged", "suspended", "blocked", "error", "high", "failed", "at risk", "degraded", "simulated degraded"].includes(value)) return styles.badgeRed;
  if (["proposed", "not verified", "example", "active example"].includes(value)) return styles.badgeNeutral;
  return styles.badgeNeutral;
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`${styles.badge} ${statusClass(status)}`}><span className={styles.badgeDot} />{status}</span>;
}

export function SearchInput({ value, onChange, placeholder, label }: { value: string; onChange: (value: string) => void; placeholder: string; label: string }) {
  return (
    <div className={styles.searchInput}>
      <AdminIcon name="search" />
      <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
      {value && <button type="button" onClick={() => onChange("")} aria-label="Clear search"><AdminIcon name="close" /></button>}
    </div>
  );
}

export function FilterToolbar({ children, resultLabel, onReset }: { children: ReactNode; resultLabel: string; onReset: () => void }) {
  return (
    <div className={styles.filterToolbar}>
      <div className={styles.filterControls}><AdminIcon name="filter" /><div>{children}</div></div>
      <div className={styles.filterMeta}><span>{resultLabel}</span><button type="button" onClick={onReset}>Reset filters</button></div>
    </div>
  );
}

export type DataColumn<T> = {
  label: string;
  render: (row: T) => ReactNode;
  className?: string;
};

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyIcon}><AdminIcon name="search" /></div>
      <h3>{title}</h3><p>{description}</p>{action}
    </div>
  );
}

export function DataTable<T extends { id: string }>({ columns, rows, onView, viewLabel = "View", emptyMessage = "Try adjusting your search or filters." }: { columns: DataColumn<T>[]; rows: T[]; onView?: (row: T) => void; viewLabel?: string; emptyMessage?: string }) {
  if (!rows.length) return <EmptyState title="No matching records" description={emptyMessage} />;
  return (
    <div className={styles.tableScroll}>
      <table className={styles.dataTable}>
        <caption className={styles.srOnly}>Synthetic records for local demonstration</caption>
        <thead><tr>{columns.map((column) => <th key={column.label} className={column.className}>{column.label}</th>)}{onView && <th><span className={styles.srOnly}>Actions</span></th>}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>{columns.map((column) => <td key={column.label} className={column.className}>{column.render(row)}</td>)}{onView && <td className={styles.rowAction}><button type="button" onClick={() => onView(row)} aria-label={`${viewLabel} for ${row.id}`}>{viewLabel}<AdminIcon name="chevron" /></button></td>}</tr>)}</tbody>
      </table>
    </div>
  );
}

function useModalA11y(open: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, onClose]);
  return { panelRef, closeRef };
}

function ModalShell({ open, title, eyebrow, onClose, children, footer, drawer = false }: { open: boolean; title: string; eyebrow?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; drawer?: boolean }) {
  const titleId = useId();
  const { panelRef, closeRef } = useModalA11y(open, onClose);
  if (!open) return null;
  return (
    <div className={drawer ? styles.drawerOverlay : styles.modalOverlay} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className={drawer ? styles.detailDrawer : styles.confirmationDialog}>
        <div className={styles.modalHeader}>
          <div>{eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}<h2 id={titleId}>{title}</h2></div>
          <button ref={closeRef} type="button" className={styles.modalClose} onClick={onClose} aria-label="Close dialog"><AdminIcon name="close" /></button>
        </div>
        <div className={styles.modalBody}>{children}</div>
        {footer && <div className={styles.modalFooter}>{footer}</div>}
      </div>
    </div>
  );
}

export function DetailDrawer({ open, title, eyebrow, onClose, children, footer }: { open: boolean; title: string; eyebrow?: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return <ModalShell open={open} title={title} eyebrow={eyebrow} onClose={onClose} footer={footer} drawer>{children}</ModalShell>;
}

export function ConfirmationDialog({ open, title, description, confirmLabel, onConfirm, onClose, danger = false }: { open: boolean; title: string; description: string; confirmLabel: string; onConfirm: () => void; onClose: () => void; danger?: boolean }) {
  return (
    <ModalShell open={open} title={title} onClose={onClose} footer={<><button type="button" className={styles.buttonSecondary} onClick={onClose}>Cancel</button><button type="button" className={danger ? styles.buttonDanger : styles.buttonPrimary} onClick={onConfirm}>{confirmLabel}</button></>}>
      <p className={styles.dialogDescription}>{description}</p>
      <div className={styles.dialogNote}><AdminIcon name="info" /><span>This confirmation only resets the local demonstration view. It does not change any record, account, setting or backend data.</span></div>
    </ModalShell>
  );
}

export function Tabs({ items, active, onChange, label }: { items: { id: string; label: string; count?: number }[]; active: string; onChange: (id: string) => void; label: string }) {
  const id = useId();
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % items.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + items.length) % items.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = items.length - 1;
    onChange(items[nextIndex].id);
    buttonRefs.current[nextIndex]?.focus();
  };
  return <div className={styles.tabs} role="tablist" aria-label={label}>{items.map((item, index) => <button key={item.id} ref={(element) => { buttonRefs.current[index] = element; }} id={`${id}-tab-${item.id}`} type="button" role="tab" aria-selected={active === item.id} tabIndex={active === item.id ? 0 : -1} className={active === item.id ? styles.tabActive : ""} onClick={() => onChange(item.id)} onKeyDown={(event) => onKeyDown(event, index)}>{item.label}{item.count !== undefined && <span>{item.count}</span>}</button>)}</div>;
}

export function Pagination({ page, pageCount, total, pageSize, onPageChange }: { page: number; pageCount: number; total: number; pageSize: number; onPageChange: (page: number) => void }) {
  const current = Math.min(Math.max(page, 1), Math.max(pageCount, 1));
  const start = total ? (current - 1) * pageSize + 1 : 0;
  const end = Math.min(current * pageSize, total);
  return (
    <nav className={styles.pagination} aria-label="Directory pagination">
      <span>Showing {start}–{end} of {total} synthetic records</span>
      <div><button type="button" disabled={current <= 1} onClick={() => onPageChange(current - 1)} aria-label="Previous page">Previous</button>{Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => <button type="button" key={pageNumber} className={pageNumber === current ? styles.pageActive : ""} aria-current={pageNumber === current ? "page" : undefined} onClick={() => onPageChange(pageNumber)}>{pageNumber}</button>)}<button type="button" disabled={current >= pageCount} onClick={() => onPageChange(current + 1)} aria-label="Next page">Next</button></div>
    </nav>
  );
}

export function InteractiveChart({ values, labels, label, variant = "line", accent = "green" }: { values: number[]; labels: string[]; label: string; variant?: "line" | "bars"; accent?: "green" | "terracotta" | "sun" }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const gradientId = `chart-gradient-${useId().replace(/:/g, "")}`;
  const width = 640;
  const height = 220;
  const left = 44;
  const right = 18;
  const top = 18;
  const bottom = 38;
  const baseY = height - bottom;
  const plotWidth = width - left - right;
  const plotHeight = baseY - top;
  const maxValue = Math.max(...values, 1);
  const scaleMax = Math.max(10, Math.ceil(maxValue * 1.15));
  const xFor = (index: number) => left + (values.length <= 1 ? plotWidth / 2 : index * (plotWidth / (values.length - 1)));
  const yFor = (value: number) => top + (1 - value / scaleMax) * plotHeight;
  const points = values.map((value, index) => `${xFor(index)},${yFor(value)}`).join(" ");
  const areaPath = values.length ? `M ${xFor(0)} ${baseY} L ${values.map((value, index) => `${xFor(index)} ${yFor(value)}`).join(" L ")} L ${xFor(values.length - 1)} ${baseY} Z` : "";
  const linePath = values.map((value, index) => `${index === 0 ? "M" : "L"} ${xFor(index)} ${yFor(value)}`).join(" ");
  const accentColor = accent === "terracotta" ? "#c7431f" : accent === "sun" ? "#d99a12" : "#17452e";
  const activeValue = activeIndex === null ? null : values[activeIndex];
  const activeLabel = activeIndex === null ? null : labels[activeIndex];
  const showPoint = (index: number) => setActiveIndex(index);
  const hidePoint = () => setActiveIndex(null);
  return (
    <div className={styles.interactiveChart}>
      <div className={styles.chartTopline}><span><i style={{ background: accentColor }} />Synthetic series</span><span>{values.length} periods</span></div>
      <div className={styles.chartCanvas}>
        <svg viewBox={`0 0 ${width} ${height}`} className={styles.interactiveChartSvg} role="img" aria-label={label} onMouseLeave={hidePoint}>
          <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={accentColor} stopOpacity=".28" /><stop offset="100%" stopColor={accentColor} stopOpacity="0" /></linearGradient></defs>
          <title>{label}</title>
          {[0, 0.5, 1].map((fraction) => { const y = top + plotHeight * fraction; const value = Math.round(scaleMax * (1 - fraction)); return <g key={fraction}><line x1={left} x2={width - right} y1={y} y2={y} className={styles.chartAxisLine} /><text x={left - 10} y={y + 4} textAnchor="end" className={styles.chartAxisText}>{value}</text></g>; })}
          {variant === "bars" ? values.map((value, index) => { const barWidth = Math.min(54, (plotWidth / values.length) * 0.56); const x = xFor(index) - barWidth / 2; const y = yFor(value); return <rect key={labels[index] ?? index} x={x} y={y} width={barWidth} height={Math.max(4, baseY - y)} rx="7" fill={accentColor} className={styles.chartBar} tabIndex={0} aria-label={`${labels[index] ?? index}: ${value}`} onMouseEnter={() => showPoint(index)} onFocus={() => showPoint(index)} onBlur={hidePoint}><title>{`${labels[index] ?? index}: ${value}`}</title></rect>; }) : <><path d={areaPath} fill={`url(#${gradientId})`} className={styles.chartArea} /><path d={linePath} fill="none" stroke={accentColor} className={styles.chartLine} />{values.map((value, index) => <circle key={labels[index] ?? index} cx={xFor(index)} cy={yFor(value)} r="5" fill={accentColor} className={styles.chartPoint} tabIndex={0} aria-label={`${labels[index] ?? index}: ${value}`} onMouseEnter={() => showPoint(index)} onFocus={() => showPoint(index)} onBlur={hidePoint}><title>{`${labels[index] ?? index}: ${value}`}</title></circle>)}</>}
          {labels.map((item, index) => <text key={item} x={xFor(index)} y={height - 12} textAnchor="middle" className={styles.chartAxisText}>{item}</text>)}
        </svg>
        {activeIndex !== null && activeValue !== null && activeLabel && <div className={styles.chartTooltip} style={{ left: `${Math.min(86, Math.max(14, (xFor(activeIndex) / width) * 100))}%`, top: `${(yFor(activeValue) / height) * 100}%` }}><strong>{activeLabel}</strong><span>{activeValue} synthetic</span></div>}
      </div>
      <div className={styles.chartFootnote}><span><i style={{ background: accentColor }} />Synthetic data</span><span>Hover or focus a point for detail</span></div>
    </div>
  );
}

export function ActivityBars({ values, labels, label }: { values: number[]; labels: string[]; label: string }) {
  return <InteractiveChart values={values} labels={labels} label={label} variant="bars" />;
}

export function MotionPageTransition({ moduleId, children }: { moduleId: AdminModuleId; children: ReactNode }) {
  return <div className={styles.pageTransition} data-module-transition={moduleId}>{children}</div>;
}

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return <div className={styles.loadingSkeleton} aria-label="Loading synthetic preview" aria-busy="true">{Array.from({ length: rows }, (_, index) => <div key={index}><span /><span /><span /></div>)}</div>;
}

export function DetailList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return <dl className={styles.detailList}>{items.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>;
}

export function LocalNotice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return <div className={styles.localNotice} role="status"><AdminIcon name="check" /><span>{message}</span><button type="button" onClick={onDismiss} aria-label="Dismiss notification"><AdminIcon name="close" /></button></div>;
}
