"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { BrandMark } from "@/frontend/components/Logo";
import {
  ADMIN_MODULE_DEFINITIONS,
  type AdminRow,
  type AdminSection,
  type ReviewKind,
  recordSubtitle,
  recordTitle,
  statusTone,
  tabLabel,
  textValue,
} from "./admin-review";
import styles from "./admin.module.css";

export type AdminIconName =
  | "overview" | "creators" | "campaigns" | "search" | "menu" | "close"
  | "chevron" | "arrow" | "check" | "clock" | "alert" | "info" | "database"
  | "refresh" | "eye" | "shield" | "lock" | "logout" | "sparkles" | "filter"
  | "external" | "calendar" | "user" | "briefcase";

const iconPaths: Record<AdminIconName, ReactNode> = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  creators: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.4-4 2.4-6 6-6s5.6 2 6 6M16 5.5a3 3 0 0 1 0 5.8M17 14c2.8.5 4 2.5 4 6" /></>,
  campaigns: <><path d="m3 11 15-6v14L3 13v-2Z" /><path d="M11.5 11.5 13 21H7l-1.5-6M21 9v6" /></>,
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
  refresh: <><path d="M20 11a8 8 0 1 0-2 6" /><path d="M20 4v7h-7" /></>,
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>,
  shield: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m8 12 3 3 5-6" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  logout: <><path d="m10 17 5-5-5-5M15 12H3" /><path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" /></>,
  sparkles: <><path d="m12 3 1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3Z" /><path d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14Z" /></>,
  filter: <path d="M3 5h18l-7 8v6l-4 2v-8z" />,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6H5V6h6" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.5-5 3.2-7 8-7s7.5 2 8 7" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>,
};

export function AdminIcon({ name, className = "" }: { name: AdminIconName; className?: string }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`${styles.icon} ${className}`}>{iconPaths[name]}</svg>;
}

const sectionIcons = Object.fromEntries(
  ADMIN_MODULE_DEFINITIONS.map((definition) => [definition.label, definition.icon]),
) as Record<AdminSection, AdminIconName>;

export function AdminShell({
  activeSection,
  onNavigate,
  onLogout,
  onRefresh,
  production,
  assuranceVerified,
  refreshing,
  loggingOut,
  children,
}: {
  activeSection: AdminSection;
  onNavigate: (section: AdminSection) => void;
  onLogout: () => void;
  onRefresh: () => void;
  production: boolean;
  assuranceVerified: boolean;
  refreshing: boolean;
  loggingOut: boolean;
  children: ReactNode;
}) {
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!navigationOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavigationOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [navigationOpen]);

  const navigate = (section: AdminSection) => {
    onNavigate(section);
    setNavigationOpen(false);
  };

  return (
    <div className={styles.adminExperience} data-admin-experience="true">
      <div className={styles.ambient} aria-hidden="true"><span /><span /><span /></div>
      <div className={`${styles.adminShell} ${collapsed ? styles.shellCollapsed : ""}`}>
        {navigationOpen && <button type="button" className={styles.sidebarBackdrop} aria-label="Close admin navigation" onClick={() => setNavigationOpen(false)} />}
        <aside id="admin-navigation" className={`${styles.sidebar} ${navigationOpen ? styles.sidebarOpen : ""} ${collapsed ? styles.sidebarCollapsed : ""}`} aria-label="Admin navigation">
          <div className={styles.sidebarGlow} aria-hidden="true" />
          <div className={styles.sidebarTop}>
            <div className={styles.brandLockup}>
              <BrandMark className={styles.brandMark} />
              <div className={styles.brandText}><div className={styles.brandName}>yaar<span>link</span></div><div className={styles.brandSubtitle}>marketplace operations</div></div>
            </div>
            <button type="button" className={styles.sidebarCollapse} onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? "Expand admin navigation" : "Collapse admin navigation"} aria-expanded={!collapsed} title={collapsed ? "Expand navigation" : "Collapse navigation"}><AdminIcon name="chevron" /></button>
            <button type="button" className={styles.sidebarClose} onClick={() => setNavigationOpen(false)} aria-label="Close admin navigation"><AdminIcon name="close" /></button>
          </div>
          <div className={styles.workspaceLabel}><span className={styles.liveDot} /><span>{production ? "Production workspace" : "Preview workspace"}</span></div>
          <nav className={styles.sidebarNav} aria-label="Admin modules">
            {(["Workspace", "Marketplace", "People & moderation", "Operations"] as const).map((group) => {
              const definitions = ADMIN_MODULE_DEFINITIONS.filter((definition) => definition.group === group);
              if (!definitions.length) return null;
              return <div className={styles.navGroup} key={group}><p className={styles.navGroupLabel}>{group}</p><div className={styles.navItems}>{definitions.map((definition) => {
                const section = definition.label;
                const active = section === activeSection;
                return <button type="button" key={section} className={`${styles.navItem} ${active ? styles.navItemActive : ""}`} aria-current={active ? "page" : undefined} title={collapsed ? section : undefined} onClick={() => navigate(section)}><span className={styles.navIcon}><AdminIcon name={sectionIcons[section]} /></span><span className={styles.navLabel}>{section}</span>{active && <span className={styles.navActiveDot} aria-hidden="true" />}</button>;
              })}</div></div>;
            })}
          </nav>
          <div className={styles.sidebarFooter}>
            <div className={styles.sidebarSecurityIcon}><AdminIcon name="shield" /></div>
            <div className={styles.sidebarFooterCopy}><strong>Secure review</strong><p>AAL2 verified<br />Server-enforced decisions</p></div>
          </div>
          <button type="button" className={styles.logoutButton} disabled={loggingOut} onClick={onLogout}><AdminIcon name="logout" /><span>{loggingOut ? "Signing out…" : "Secure logout"}</span></button>
        </aside>
        <div className={styles.adminBody}>
          <header className={styles.adminHeader}>
            <div className={styles.headerLeft}>
              <button type="button" className={styles.mobileMenuButton} onClick={() => setNavigationOpen(true)} aria-label="Open admin navigation" aria-expanded={navigationOpen} aria-controls="admin-navigation"><AdminIcon name="menu" /></button>
              <div className={styles.breadcrumb}><span>YaarLink</span><AdminIcon name="chevron" /><span>Admin</span><AdminIcon name="chevron" /><strong>{activeSection}</strong></div>
            </div>
            <div className={styles.headerActions}>
              <span className={styles.sessionBadge}><AdminIcon name="lock" />{assuranceVerified ? "AAL2 session" : "Session check"}</span>
              <button type="button" className={styles.refreshButton} onClick={onRefresh} disabled={refreshing} aria-label="Refresh marketplace queues"><AdminIcon name="refresh" /><span>{refreshing ? "Refreshing…" : "Refresh"}</span></button>
            </div>
          </header>
          <div className={styles.adminContent}>{children}</div>
        </div>
      </div>
    </div>
  );
}

export function PageHeading({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return <div className={styles.pageHeading}><div><p className={styles.eyebrow}>{eyebrow}</p><h1>{title}</h1><p className={styles.pageDescription}>{description}</p></div>{actions && <div className={styles.pageActions}>{actions}</div>}</div>;
}

export function SectionCard({ title, description, action, children, className = "" }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  const titleId = useId();
  return <section className={`${styles.sectionCard} ${className}`} aria-labelledby={titleId}><div className={styles.sectionHeader}><div><h2 id={titleId}>{title}</h2>{description && <p>{description}</p>}</div>{action && <div className={styles.sectionAction}>{action}</div>}</div>{children}</section>;
}

export function StatCard({ label, value, detail, icon, tone = "green" }: { label: string; value: string | number; detail: string; icon: AdminIconName; tone?: "green" | "terracotta" | "sun" | "muted" }) {
  return <article className={`${styles.statCard} ${styles[`stat-${tone}`]}`}><div className={styles.statTop}><span>{label}</span><span className={styles.statIcon}><AdminIcon name={icon} /></span></div><strong className={styles.statValue}>{typeof value === "number" ? value.toLocaleString("en-IN") : value}</strong><p>{detail}</p><span className={styles.statCorner} aria-hidden="true" /></article>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone = statusTone(status);
  return <span className={`${styles.badge} ${styles[`badge-${tone}`]}`}><span className={styles.badgeDot} />{status.replaceAll("_", " ")}</span>;
}

export function SearchInput({ value, onChange, placeholder, label }: { value: string; onChange: (value: string) => void; placeholder: string; label: string }) {
  return <div className={styles.searchInput}><AdminIcon name="search" /><input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />{value && <button type="button" onClick={() => onChange("")} aria-label="Clear search"><AdminIcon name="close" /></button>}</div>;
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

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className={styles.emptyState}><div className={styles.emptyIcon}><AdminIcon name="search" /></div><h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return <div className={styles.loadingSkeleton} aria-label="Loading marketplace queues" aria-busy="true">{Array.from({ length: rows }, (_, index) => <div key={index}><span /><span /><span /></div>)}</div>;
}

export function QueueTable({ rows, kind, onView, readOnly = false }: { rows: AdminRow[]; kind: ReviewKind; onView: (row: AdminRow) => void; readOnly?: boolean }) {
  if (!rows.length) return <EmptyState title="No records in this view" description="Try another status or search. If queues are unavailable, refresh after checking the admin configuration." />;
  const viewLabel = (row: AdminRow) => `${readOnly ? "View sample" : "View and review"} ${recordTitle(row, kind)}`;
  const actionLabel = readOnly ? "View sample" : "Review";
  return <>
    <div className={styles.tableScroll}><table className={styles.dataTable}><caption className={styles.srOnly}>{kind === "creator" ? "Creator" : "Campaign"} records returned by the {readOnly ? "read-only Preview sample queue" : "marketplace review queue"}</caption><thead><tr><th>Record</th><th>Details</th><th>Status</th><th>Created</th><th><span className={styles.srOnly}>Actions</span></th></tr></thead><tbody>{rows.map((row) => <tr key={textValue(row, "id")}><td><strong>{recordTitle(row, kind)}</strong><span className={styles.cellMeta}>{textValue(row, "id")}</span></td><td><span className={styles.objectiveCell}>{recordSubtitle(row, kind)}</span></td><td><StatusBadge status={textValue(row, "status") || "unknown"} /></td><td><span className={styles.dateCell}>{textValue(row, "created_at") || "Not provided"}</span></td><td className={styles.rowAction}><button type="button" onClick={() => onView(row)} aria-label={viewLabel(row)}>{actionLabel}<AdminIcon name="chevron" /></button></td></tr>)}</tbody></table></div>
    <div className={styles.mobileQueueList}>{rows.map((row) => <article key={textValue(row, "id")} className={styles.mobileQueueCard}><div className={styles.mobileQueueTop}><div><h3>{recordTitle(row, kind)}</h3><p>{recordSubtitle(row, kind)}</p></div><StatusBadge status={textValue(row, "status") || "unknown"} /></div><div className={styles.mobileQueueMeta}><span>ID {textValue(row, "id")}</span><span>{textValue(row, "created_at") || "Created not provided"}</span></div><button type="button" onClick={() => onView(row)} aria-label={viewLabel(row)}>{readOnly ? "View sample" : "View and review"}<AdminIcon name="arrow" /></button></article>)}</div>
  </>;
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
  return <div className={drawer ? styles.drawerOverlay : styles.modalOverlay} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className={drawer ? styles.detailDrawer : styles.confirmationDialog}><div className={styles.modalHeader}><div>{eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}<h2 id={titleId}>{title}</h2></div><button ref={closeRef} type="button" className={styles.modalClose} onClick={onClose} aria-label="Close dialog"><AdminIcon name="close" /></button></div><div className={styles.modalBody}>{children}</div>{footer && <div className={styles.modalFooter}>{footer}</div>}</div></div>;
}

export function DetailDrawer({ open, title, eyebrow, onClose, children, footer }: { open: boolean; title: string; eyebrow?: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return <ModalShell open={open} title={title} eyebrow={eyebrow} onClose={onClose} footer={footer} drawer>{children}</ModalShell>;
}

export function ConfirmationDialog({ open, title, description, confirmLabel, onConfirm, onClose, danger = false, busy = false }: { open: boolean; title: string; description: string; confirmLabel: string; onConfirm: () => void; onClose: () => void; danger?: boolean; busy?: boolean }) {
  return <ModalShell open={open} title={title} onClose={onClose} footer={<><button type="button" className={styles.buttonSecondary} disabled={busy} onClick={onClose}>Cancel</button><button type="button" className={danger ? styles.buttonDanger : styles.buttonPrimary} disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : confirmLabel}</button></>}><p className={styles.dialogDescription}>{description}</p><div className={styles.dialogNote}><AdminIcon name="info" /><span>This operation is sent to the authenticated admin service and is recorded in the audit log when supported.</span></div></ModalShell>;
}

export function Feedback({ message, error }: { message?: string; error?: string }) {
  if (error) return <div className={`${styles.feedback} ${styles.feedbackError}`} role="alert"><AdminIcon name="alert" /><span>{error}</span></div>;
  if (message) return <div className={`${styles.feedback} ${styles.feedbackSuccess}`} role="status"><AdminIcon name="check" /><span>{message}</span></div>;
  return null;
}

export function formatTabLabel(label: string) {
  return tabLabel(label);
}
