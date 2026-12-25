"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LANGS, useLang, type Lang, type TranslationKey } from "@/frontend/i18n";
import { requestLogout, type SessionLoadStatus } from "@/frontend/session";
import { useSession, type SessionStateUser } from "@/frontend/session-context";
import { buildAuthPath, DEFAULT_RETURN_TO, safeReturnTo } from "@/shared/return-to";
import { BrandMark, Logo } from "./Logo";

type IconName =
  | "home"
  | "briefcase"
  | "users"
  | "sparkles"
  | "globe"
  | "chevron-down"
  | "chevron-left"
  | "chevron-right"
  | "pin"
  | "menu"
  | "close"
  | "dashboard"
  | "account"
  | "logout"
  | "info"
  | "login"
  | "signup"
  | "campaign"
  | "arrow-right";

const iconPaths: Record<IconName, ReactNode> = {
  home: <><path d="m3 10.5 9-7.5 9 7.5" /><path d="M5 9.5V21h14V9.5M9 21v-7h6v7" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.4-4 2.4-6 6-6s5.6 2 6 6M16 5.5a3 3 0 0 1 0 5.8M17 14c2.8.5 4 2.5 4 6" /></>,
  sparkles: <><path d="m12 3 1.4 4.1L17.5 8.5l-4.1 1.4L12 14l-1.4-4.1-4.1-1.4 4.1-1.4L12 3Z" /><path d="m19 14 .7 2.3L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.7L19 14ZM5 14l.7 2.3L8 17l-2.3.7L5 20l-.7-2.3L2 17l2.3-.7L5 14Z" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.2 2.4 3.3 5.4 3.3 9S14.2 18.6 12 21c-2.2-2.4-3.3-5.4-3.3-9S9.8 5.4 12 3Z" /></>,
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  "chevron-left": <path d="m15 18-6-6 6-6" />,
  "chevron-right": <path d="m9 18 6-6-6-6" />,
  pin: <><path d="m8 3 8 0-1 6 3 3v2H6v-2l3-3-1-6Z" /><path d="M12 14v7" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  account: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.5-5 3.2-7 8-7s7.5 2 8 7" /></>,
  logout: <><path d="m10 17 5-5-5-5M15 12H3" /><path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  login: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" /></>,
  signup: <><circle cx="10" cy="8" r="4" /><path d="M2 21c.5-5 3.2-7 8-7 2.2 0 4 .5 5.3 1.5M19 14v6M16 17h6" /></>,
  campaign: <><path d="m3 11 15-6v14L3 13v-2Z" /><path d="M11.5 15.5 13 21H7l-1.5-6M21 9v6" /></>,
  "arrow-right": <path d="M4 12h16m-6-6 6 6-6 6" />,
};

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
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
      className={`${className} shrink-0`}
    >
      {iconPaths[name]}
    </svg>
  );
}

type NavItemData = {
  href: string;
  labelKey: TranslationKey;
  icon: IconName;
};

type Workspace = "brand" | "creator";

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  const path = href.split("?")[0];
  return pathname === path || pathname.startsWith(`${path}/`);
}

function initialsFor(name?: string) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (!parts.length) return "Y";
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "Y";
}

function NavLink({
  item,
  active,
  expanded,
  sub = false,
  onNavigate,
}: {
  item: NavItemData;
  active: boolean;
  expanded: boolean;
  sub?: boolean;
  onNavigate: () => void;
}) {
  const { t } = useLang();
  const label = t(item.labelKey);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      title={!expanded ? label : undefined}
      data-sidebar-nav={item.href}
      className={`flex min-h-11 items-center gap-3 rounded-2xl border text-[13px] font-bold transition-colors duration-200 ${
        expanded ? "px-3" : "justify-center px-0"
      } ${sub && expanded ? "ml-3 border-l border-paper/15 rounded-l-none" : ""} ${
        active
          ? "border-sun/50 bg-sun text-ink shadow-[0_4px_16px_rgba(255,197,61,0.16)]"
          : "border-transparent text-paper/75 hover:border-paper/10 hover:bg-paper/10 hover:text-paper"
      }`}
    >
      <Icon name={item.icon} className="h-[19px] w-[19px]" />
      <span className={expanded ? "min-w-0 flex-1 truncate text-left" : "hidden"}>{label}</span>
      {active && expanded && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />}
    </Link>
  );
}

function NavGroup({
  group,
  labelKey,
  icon,
  open,
  expanded,
  active,
  prefix,
  onToggle,
  children,
}: {
  group: string;
  labelKey: TranslationKey;
  icon: IconName;
  open: boolean;
  expanded: boolean;
  active: boolean;
  prefix: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { t } = useLang();
  const label = t(labelKey);
  const panelId = `${prefix}-${group}-panel`;
  return (
    <div>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open && expanded}
        aria-controls={panelId}
        title={!expanded ? label : undefined}
        onClick={onToggle}
        className={`flex min-h-11 w-full items-center gap-3 rounded-2xl border text-[13px] font-bold transition-colors duration-200 ${
          expanded ? "px-3" : "justify-center px-0"
        } ${
          active
            ? "border-sun/30 bg-sun/15 text-sun"
            : "border-transparent text-paper/75 hover:border-paper/10 hover:bg-paper/10 hover:text-paper"
        }`}
      >
        <Icon name={icon} className="h-[19px] w-[19px]" />
        <span className={expanded ? "min-w-0 flex-1 truncate text-left" : "hidden"}>{label}</span>
        {expanded && (
          <Icon
            name="chevron-down"
            className={`h-4 w-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          />
        )}
      </button>
      <div id={panelId} hidden={!open || !expanded} className="mt-1">
        <div className="grid gap-1">{children}</div>
      </div>
    </div>
  );
}

function ProfileCard({
  user,
  expanded,
  status,
  onNavigate,
}: {
  user: SessionStateUser;
  expanded: boolean;
  status: SessionLoadStatus;
  onNavigate: () => void;
}) {
  const { t } = useLang();
  const profile = "name" in user ? user : null;
  const meta = profile?.email ?? (status === "loading" ? t("session.checking") : t("dash.bothAccount"));
  return (
    <div>
      <Link
        href="/account"
        onClick={onNavigate}
        aria-label={t("nav.account")}
        title={!expanded ? t("nav.account") : undefined}
        className={`flex items-center gap-3 rounded-2xl border border-paper/15 bg-paper/10 p-2 transition-colors hover:bg-paper/15 ${
          expanded ? "" : "justify-center"
        }`}
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-sun/60 bg-sun text-[13px] font-black text-ink" aria-hidden="true">
          {initialsFor(profile?.name)}
        </span>
        <span className={expanded ? "min-w-0 flex-1" : "hidden"}>
          <span className="block truncate text-[13px] font-extrabold text-paper">
            {profile?.name ?? t("nav.account")}
          </span>
          <span className="mt-0.5 block truncate text-[11px] font-medium text-paper/60">{meta}</span>
        </span>
      </Link>
      {expanded && <p className="mt-2 px-1 text-[11px] leading-relaxed text-paper/55">{t("side.workspaceHint")}</p>}
    </div>
  );
}

function GuestCard({ expanded, href, onNavigate }: { expanded: boolean; href: string; onNavigate: () => void }) {
  const { t } = useLang();
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-label={t("side.loggedOutTitle")}
      title={!expanded ? t("side.loggedOutTitle") : undefined}
      className={`flex items-center gap-3 rounded-2xl border border-paper/15 bg-paper/10 p-2 transition-colors hover:bg-paper/15 ${
        expanded ? "" : "justify-center"
      }`}
    >
      <BrandMark className="bg-paper/15" />
      <span className={expanded ? "min-w-0 flex-1" : "hidden"}>
        <span className="block text-[13px] font-extrabold text-paper">{t("side.loggedOutTitle")}</span>
        <span className="mt-1 block text-[11px] leading-relaxed text-paper/60">{t("side.loggedOutBody")}</span>
      </span>
    </Link>
  );
}

function InformationCard({ expanded, onNavigate }: { expanded: boolean; onNavigate: () => void }) {
  const { t } = useLang();
  if (!expanded) {
    return (
      <NavLink
        item={{ href: "/how-it-works", labelKey: "nav.how", icon: "info" }}
        active={false}
        expanded={false}
        onNavigate={onNavigate}
      />
    );
  }
  return (
    <Link
      href="/how-it-works"
      onClick={onNavigate}
      className="group block rounded-2xl border border-paper/15 bg-gradient-to-br from-paper/15 to-paper/5 p-3 transition-colors hover:border-sun/40 hover:bg-paper/15"
    >
      <span className="block text-[10px] font-black uppercase tracking-[0.16em] text-sun">{t("side.infoEyebrow")}</span>
      <span className="mt-1.5 block text-[13px] font-extrabold leading-snug text-paper">{t("side.infoTitle")}</span>
      <span className="mt-1.5 block text-[11px] leading-relaxed text-paper/60">{t("side.infoBody")}</span>
      <span className="mt-2.5 flex items-center gap-1.5 text-[11px] font-bold text-sun">
        {t("side.infoLink")} <Icon name="arrow-right" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function NavigationBody({
  id,
  prefix,
  expanded,
  mobile = false,
  user,
  status,
  pathname,
  activeWorkspace,
  openGroups,
  onToggleGroup,
  onNavigate,
  onRetry,
  onLogout,
  loggingOut,
  logoutFailed,
}: {
  id: string;
  prefix: string;
  expanded: boolean;
  mobile?: boolean;
  user: SessionStateUser | null;
  status: SessionLoadStatus;
  pathname: string;
  activeWorkspace: Workspace | null;
  openGroups: Record<string, boolean>;
  onToggleGroup: (group: string) => void;
  onNavigate: () => void;
  onRetry: () => void;
  onLogout: () => void;
  loggingOut: boolean;
  logoutFailed: boolean;
}) {
  const { t, lang, pendingLang, languagePending, setLang } = useLang();
  const displayLang = pendingLang ?? lang;
  const currentLanguage = LANGS.find((language) => language.code === displayLang) ?? LANGS[0];
  const authReturnTo = pathname && pathname !== "/" ? safeReturnTo(pathname, DEFAULT_RETURN_TO) : DEFAULT_RETURN_TO;
  const loginHref = buildAuthPath("/login", { returnTo: authReturnTo });
  const signupHref = buildAuthPath("/signup", { returnTo: authReturnTo });
  const isLoggedIn = Boolean(user);
  const dashboardActive = pathname === "/dashboard" && activeWorkspace === null;
  const discoverActive =
    isActivePath(pathname, "/brands") ||
    isActivePath(pathname, "/creators") ||
    isActivePath(pathname, "/campaigns") ||
    isActivePath(pathname, "/how-it-works") ||
    isActivePath(pathname, "/about") ||
    isActivePath(pathname, "/contact");
  const workspacesActive = pathname === "/dashboard" && activeWorkspace !== null;

  const homeItem: NavItemData = { href: "/", labelKey: "side.home", icon: "home" };
  const brandsItem: NavItemData = { href: "/brands", labelKey: "foot.brands", icon: "briefcase" };
  const creatorsItem: NavItemData = { href: "/creators", labelKey: "foot.creators", icon: "users" };
  const howItem: NavItemData = { href: "/how-it-works", labelKey: "nav.how", icon: "sparkles" };
  const campaignsItem: NavItemData = { href: "/campaigns", labelKey: "nav.campaigns", icon: "campaign" };
  const aboutItem: NavItemData = { href: "/about", labelKey: "nav.about", icon: "info" };
  const contactItem: NavItemData = { href: "/contact", labelKey: "nav.contact", icon: "account" };

  return (
    <div
      id={id}
      className={mobile ? "flex min-h-full flex-col px-4 pb-0" : "px-2 pb-4"}
    >
      {user ? (
        <ProfileCard user={user} expanded={expanded} status={status} onNavigate={onNavigate} />
      ) : (
        <GuestCard expanded={expanded} href={signupHref} onNavigate={onNavigate} />
      )}

      <nav aria-label={t("nav.primary")} className="mt-4 grid gap-1">
        <NavLink item={homeItem} active={isActivePath(pathname, "/")} expanded={expanded} onNavigate={onNavigate} />
        {isLoggedIn ? (
          <>
            <NavLink
              item={{ href: "/dashboard", labelKey: "nav.dashboard", icon: "dashboard" }}
              active={dashboardActive}
              expanded={expanded}
              onNavigate={onNavigate}
            />
            <NavGroup
              group="workspaces"
              labelKey="side.workspaces"
              icon="dashboard"
              open={openGroups.workspaces !== false}
              expanded={expanded}
              active={workspacesActive}
              prefix={prefix}
              onToggle={() => onToggleGroup("workspaces")}
            >
              <NavLink
                item={{ href: "/dashboard?view=brand", labelKey: "dash.brandWorkspace", icon: "briefcase" }}
                active={pathname === "/dashboard" && activeWorkspace === "brand"}
                expanded={expanded}
                sub
                onNavigate={onNavigate}
              />
              <NavLink
                item={{ href: "/dashboard?view=creator", labelKey: "dash.creatorWorkspace", icon: "users" }}
                active={pathname === "/dashboard" && activeWorkspace === "creator"}
                expanded={expanded}
                sub
                onNavigate={onNavigate}
              />
            </NavGroup>
            <NavGroup
              group="discover"
              labelKey="side.discover"
              icon="globe"
              open={openGroups.discover === true}
              expanded={expanded}
              active={discoverActive}
              prefix={prefix}
              onToggle={() => onToggleGroup("discover")}
            >
              <NavLink item={brandsItem} active={isActivePath(pathname, "/brands")} expanded={expanded} sub onNavigate={onNavigate} />
              <NavLink item={creatorsItem} active={isActivePath(pathname, "/creators")} expanded={expanded} sub onNavigate={onNavigate} />
              <NavLink item={campaignsItem} active={isActivePath(pathname, "/campaigns")} expanded={expanded} sub onNavigate={onNavigate} />
              <NavLink item={howItem} active={isActivePath(pathname, "/how-it-works")} expanded={expanded} sub onNavigate={onNavigate} />
              <NavLink item={aboutItem} active={isActivePath(pathname, "/about")} expanded={expanded} sub onNavigate={onNavigate} />
              <NavLink item={contactItem} active={isActivePath(pathname, "/contact")} expanded={expanded} sub onNavigate={onNavigate} />
            </NavGroup>
            <NavLink
              item={{ href: "/account", labelKey: "nav.account", icon: "account" }}
              active={isActivePath(pathname, "/account")}
              expanded={expanded}
              onNavigate={onNavigate}
            />
          </>
        ) : (
          <>
            <NavLink item={brandsItem} active={isActivePath(pathname, "/brands")} expanded={expanded} onNavigate={onNavigate} />
            <NavLink item={creatorsItem} active={isActivePath(pathname, "/creators")} expanded={expanded} onNavigate={onNavigate} />
            <NavLink item={howItem} active={isActivePath(pathname, "/how-it-works")} expanded={expanded} onNavigate={onNavigate} />
            <NavGroup
              group="discover"
              labelKey="side.discover"
              icon="globe"
              open={openGroups.discover === true}
              expanded={expanded}
              active={discoverActive}
              prefix={prefix}
              onToggle={() => onToggleGroup("discover")}
            >
              <NavLink item={campaignsItem} active={isActivePath(pathname, "/campaigns")} expanded={expanded} sub onNavigate={onNavigate} />
              <NavLink item={aboutItem} active={isActivePath(pathname, "/about")} expanded={expanded} sub onNavigate={onNavigate} />
              <NavLink item={contactItem} active={isActivePath(pathname, "/contact")} expanded={expanded} sub onNavigate={onNavigate} />
            </NavGroup>
          </>
        )}
      </nav>

      {status === "error" && (
        <div role="alert" className="mt-3 rounded-2xl border border-red-300/30 bg-red-950/30 p-3 text-[11px] font-semibold leading-relaxed text-red-100">
          <p>{t("session.unavailable")}</p>
          <button type="button" onClick={onRetry} className="mt-2 min-h-9 rounded-xl bg-paper px-3 py-1.5 text-[12px] font-bold text-ink">
            {t("common.retry")}
          </button>
        </div>
      )}

      <div className="mt-4">
        <InformationCard expanded={expanded} onNavigate={onNavigate} />
      </div>

      <div className={`mt-3 flex ${expanded ? "items-center gap-2" : "justify-center"}`}>
        {expanded && <Icon name="globe" className="h-4 w-4 text-paper/60" />}
        <select
          aria-label={`${t("nav.chooseLanguage")}: ${currentLanguage.label}`}
          aria-busy={languagePending}
          title={!expanded ? `${t("nav.chooseLanguage")}: ${currentLanguage.label}` : undefined}
          value={displayLang}
          disabled={languagePending}
          onChange={(event) => void setLang(event.target.value as Lang)}
          className={`min-h-11 rounded-xl border border-paper/15 bg-ink/60 text-paper outline-none disabled:cursor-wait disabled:opacity-60 ${
            expanded ? "min-w-0 flex-1 px-3 text-[12px] font-bold" : "w-11 px-1 text-[11px] font-black"
          }`}
        >
          {LANGS.map((language) => (
            <option key={language.code} value={language.code} className="bg-ink text-paper">
              {expanded ? language.label : language.short}
            </option>
          ))}
        </select>
      </div>

      <div
        className={
          mobile && (user || status !== "error")
            ? "sidebar-account-actions sticky bottom-0 z-10 -mx-4 mt-auto grid gap-2 border-t border-paper/15 bg-ink/95 px-4 pb-3 pt-3 backdrop-blur-xl"
            : "mt-3 grid gap-2"
        }
      >
        {user ? (
          <button
            type="button"
            onClick={() => void onLogout()}
            disabled={loggingOut}
            aria-busy={loggingOut}
            aria-label={loggingOut ? t("session.loggingOut") : t("nav.logout")}
            title={!expanded ? (loggingOut ? t("session.loggingOut") : t("nav.logout")) : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-2xl border border-paper/15 text-[13px] font-bold text-paper/75 transition-colors hover:border-red-300/30 hover:bg-red-950/30 hover:text-red-100 disabled:cursor-wait disabled:opacity-60 ${
              expanded ? "px-3" : "justify-center px-0"
            }`}
          >
            <Icon name="logout" className="h-[19px] w-[19px]" />
            <span className={expanded ? "truncate" : "hidden"}>{loggingOut ? t("session.loggingOut") : t("nav.logout")}</span>
          </button>
        ) : status === "loading" ? (
          <div role="status" aria-live="polite" className={`flex min-h-11 items-center gap-2 rounded-2xl border border-paper/10 px-3 text-[11px] font-semibold text-paper/60 ${expanded ? "" : "justify-center"}`}>
            <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-paper/25 border-t-sun motion-reduce:animate-none" />
            <span className={expanded ? "" : "sr-only"}>{t("session.checking")}</span>
          </div>
        ) : status === "error" ? null : (
          <>
            <NavLink item={{ href: loginHref, labelKey: "nav.login", icon: "login" }} active={false} expanded={expanded} onNavigate={onNavigate} />
            <NavLink item={{ href: signupHref, labelKey: "nav.signup", icon: "signup" }} active={false} expanded={expanded} onNavigate={onNavigate} />
          </>
        )}
        {logoutFailed && user && (
          <p role="alert" className="rounded-xl border border-red-300/30 bg-red-950/30 px-3 py-2 text-[11px] font-semibold leading-relaxed text-red-100">
            {t("session.logoutFailed")}
          </p>
        )}
      </div>
    </div>
  );
}

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function focusableElements(container: HTMLElement | null) {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) => element.getClientRects().length > 0 && element.getAttribute("aria-hidden") !== "true",
  );
}

export default function Sidebar() {
  const { t } = useLang();
  const pathname = usePathname() ?? "/";
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    user,
    status: sessionStatus,
    refresh: retrySessionCheck,
    refreshUser,
    markLoggedOut,
  } = useSession();
  const generatedId = useId().replace(/:/g, "");
  const prefix = `sidebar-${generatedId}`;
  const sidebarRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const mobileButtonRef = useRef<HTMLButtonElement>(null);
  const profileRequestRef = useRef<string | null>(null);
  const [desktop, setDesktop] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [clickedOpen, setClickedOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ workspaces: true, discover: false });
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const searchKey = searchParams.toString();
  const routeKey = `${pathname}?${searchKey}`;
  const [lastRouteKey, setLastRouteKey] = useState(routeKey);
  const expanded = pinned || clickedOpen || hovered || focused;
  // Hover expansion is temporary. Persistent clicks, pinning, and keyboard
  // focus reserve a wider content gutter so they never cover page content.
  const docked = pinned || clickedOpen || focused;
  const requestedWorkspace = searchParams.get("view");
  const activeWorkspace: Workspace | null = requestedWorkspace === "brand" || requestedWorkspace === "creator" ? requestedWorkspace : null;
  const isAdminPath = pathname.startsWith("/admin");

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => {
      setDesktop(media.matches);
      if (!media.matches) {
        setHovered(false);
        setFocused(false);
      }
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  // Match the existing session provider's render-time route reconciliation:
  // a query-only workspace navigation also closes transient drawer state.
  if (lastRouteKey !== routeKey) {
    setLastRouteKey(routeKey);
    setMobileOpen(false);
    setClickedOpen(false);
    setHovered(false);
    setFocused(false);
    setLogoutFailed(false);
  }

  // The server deliberately sends only an identity. Load the existing full
  // profile through the shared session API once, without adding PII to SSR.
  useEffect(() => {
    if (isAdminPath || !user || "name" in user) {
      profileRequestRef.current = null;
      return;
    }
    if (profileRequestRef.current === user.id) return;
    profileRequestRef.current = user.id;
    void refreshUser().catch(() => {});
  }, [isAdminPath, refreshUser, user]);

  useEffect(() => {
    if (!desktop || !expanded || pinned) return;
    const onPointerDown = (event: PointerEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        setClickedOpen(false);
        setHovered(false);
        setFocused(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [desktop, expanded, pinned]);

  useEffect(() => {
    if (!desktop || mobileOpen || !expanded || pinned) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setClickedOpen(false);
      setHovered(false);
      setFocused(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [desktop, expanded, mobileOpen, pinned]);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const mobileButton = mobileButtonRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      const closeButton = drawerRef.current?.querySelector<HTMLElement>("[data-sidebar-drawer-close]");
      (closeButton ?? drawerRef.current)?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobile();
        return;
      }
      if (event.key !== "Tab") return;
      const drawer = drawerRef.current;
      const focusable = focusableElements(drawer);
      if (!drawer) return;
      if (!focusable.length) {
        event.preventDefault();
        drawer.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !drawer.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !drawer.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (previousFocus?.isConnected && !previousFocus.closest("[data-sidebar-drawer]")) previousFocus.focus();
      else mobileButton?.focus();
    };
  }, [closeMobile, mobileOpen]);

  const toggleGroup = (group: string) => {
    setOpenGroups((current) => ({ ...current, [group]: !(current[group] ?? false) }));
  };
  const toggleDesktopGroup = (group: string) => {
    if (!expanded) {
      // The first interaction with a collapsed rail opens both the rail and
      // the requested submenu instead of immediately closing a default-open
      // workspace group.
      setClickedOpen(true);
      setOpenGroups((current) => ({ ...current, [group]: true }));
      return;
    }
    toggleGroup(group);
  };
  const navigateDesktop = () => {
    setClickedOpen(false);
    setHovered(false);
    setFocused(false);
  };
  const navigateMobile = () => closeMobile();

  const toggleExpanded = () => {
    if (expanded) {
      // Collapsing a pinned rail also releases the pin; otherwise the pin
      // would immediately keep the expanded state active.
      setPinned(false);
      setClickedOpen(false);
      setHovered(false);
      setFocused(false);
    } else {
      setClickedOpen(true);
    }
  };
  const togglePinned = () => {
    if (pinned) {
      setPinned(false);
      setClickedOpen(false);
      setHovered(false);
      setFocused(false);
    } else {
      setPinned(true);
      setClickedOpen(false);
    }
  };

  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutFailed(false);
    let loggedOut = false;
    try {
      loggedOut = await requestLogout();
    } catch {
      loggedOut = false;
    }
    if (!loggedOut) {
      setLogoutFailed(true);
      setLoggingOut(false);
      return;
    }
    markLoggedOut();
    setLoggingOut(false);
    setMobileOpen(false);
    router.push("/");
    router.refresh();
  };

  if (isAdminPath) return null;

  const navigationBody = (mobile: boolean) => (
    <NavigationBody
      id={mobile ? "sidebar-mobile-navigation-body" : `${prefix}-navigation-body`}
      prefix={mobile ? "sidebar-mobile" : prefix}
      expanded={mobile ? true : expanded}
      mobile={mobile}
      user={user}
      status={sessionStatus}
      pathname={pathname}
      activeWorkspace={activeWorkspace}
      openGroups={openGroups}
      onToggleGroup={mobile ? toggleGroup : toggleDesktopGroup}
      onNavigate={mobile ? navigateMobile : navigateDesktop}
      onRetry={retrySessionCheck}
      onLogout={logout}
      loggingOut={loggingOut}
      logoutFailed={logoutFailed}
    />
  );

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:font-bold focus:text-white"
      >
        {t("a11y.skipToContent")}
      </a>

      <aside
        ref={sidebarRef}
        aria-label={t("nav.menu")}
        data-sidebar-rail
        data-state={expanded ? "expanded" : "collapsed"}
        data-pinned={pinned ? "true" : "false"}
        data-sidebar-docked={docked ? "true" : "false"}
        onMouseEnter={() => {
          if (desktop) setHovered(true);
        }}
        onMouseLeave={() => {
          if (desktop) setHovered(false);
        }}
        onFocusCapture={(event) => {
          // Pointer focus must not move a control between pointerdown and
          // click. Keyboard focus still opens the rail for labelled navigation.
          if (desktop && event.target instanceof HTMLElement && event.target.matches(":focus-visible")) {
            setFocused(true);
          }
        }}
        onBlurCapture={(event) => {
          if (desktop && !event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
        }}
        className={`sidebar-rail fixed bottom-4 left-4 top-4 z-50 hidden transition-[width] duration-300 ease-out lg:flex ${
          expanded ? "w-[280px]" : "w-[76px]"
        }`}
      >
        <div className="sidebar-glass flex h-full min-h-0 w-full flex-col">
          <div className={`sidebar-header shrink-0 border-b border-paper/15 ${expanded ? "flex flex-row items-center justify-between gap-2 p-3" : "flex flex-col items-center gap-2 p-2"}`}>
            <Logo dark compact={!expanded} onClick={navigateDesktop} className={expanded ? "min-w-0" : "justify-center"} />
            <div className={`flex shrink-0 items-center gap-1 ${expanded ? "" : "justify-center"}`}>
              {expanded && (
                <button
                  type="button"
                  onClick={togglePinned}
                  aria-label={pinned ? t("side.unpin") : t("side.pin")}
                  aria-pressed={pinned}
                  title={pinned ? t("side.unpin") : t("side.pin")}
                  className={`grid h-9 w-9 place-items-center rounded-xl border transition-colors ${pinned ? "border-sun/50 bg-sun text-ink" : "border-paper/15 text-paper/65 hover:bg-paper/10 hover:text-paper"}`}
                >
                  <Icon name="pin" className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={toggleExpanded}
                aria-label={expanded ? t("side.collapse") : t("side.expand")}
                aria-expanded={expanded}
                aria-controls={`${prefix}-navigation-body`}
                title={expanded ? t("side.collapse") : t("side.expand")}
                className="grid h-9 w-9 place-items-center rounded-xl border border-paper/15 text-paper/70 transition-colors hover:bg-paper/10 hover:text-paper"
              >
                <Icon name={expanded ? "chevron-left" : "chevron-right"} className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
            <NavigationBody
              id={`${prefix}-navigation-body`}
              prefix={prefix}
              expanded={expanded}
              user={user}
              status={sessionStatus}
              pathname={pathname}
              activeWorkspace={activeWorkspace}
              openGroups={openGroups}
              onToggleGroup={toggleDesktopGroup}
              onNavigate={navigateDesktop}
              onRetry={retrySessionCheck}
              onLogout={logout}
              loggingOut={loggingOut}
              logoutFailed={logoutFailed}
            />
          </div>
        </div>
      </aside>

      <div className="sidebar-mobile-launcher pointer-events-none fixed inset-x-4 top-4 z-50 flex items-center justify-between lg:hidden">
        <Logo compact onClick={navigateMobile} className="pointer-events-auto rounded-2xl border border-line bg-paper/90 p-2 shadow-[0_8px_24px_rgba(28,25,23,0.14)] backdrop-blur-xl" />
        <button
          ref={mobileButtonRef}
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label={t("nav.openMenu")}
          aria-expanded={mobileOpen}
          aria-controls="sidebar-mobile-drawer"
          className="pointer-events-auto flex min-h-12 items-center gap-2 rounded-2xl border border-paper/20 bg-ink/90 px-4 text-[13px] font-bold text-paper shadow-[0_8px_24px_rgba(28,25,23,0.2)] backdrop-blur-xl"
        >
          <Icon name="menu" className="h-5 w-5" />
          <span>{t("nav.menu")}</span>
        </button>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div aria-hidden="true" className="sidebar-drawer-backdrop absolute inset-0 bg-ink/60 backdrop-blur-sm" onClick={closeMobile} />
          <aside
            id="sidebar-mobile-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.primary")}
            data-sidebar-drawer
            tabIndex={-1}
            className="sidebar-glass sidebar-drawer absolute inset-y-3 left-3 flex w-[min(88vw,360px)] min-w-0 flex-col overflow-hidden"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-paper/15 p-4">
              <Logo dark onClick={navigateMobile} />
              <button
                type="button"
                data-sidebar-drawer-close
                onClick={closeMobile}
                aria-label={t("nav.closeMenu")}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-paper/15 text-paper/75 hover:bg-paper/10 hover:text-paper"
              >
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>
            <div
              data-sidebar-mobile-main
              className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
            >
              {navigationBody(true)}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
