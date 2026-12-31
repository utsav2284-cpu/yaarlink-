"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_MODULES, type AdminModuleId } from "./admin-preview-data";
import { AdminModuleView, type DetailState } from "./admin-preview-modules";
import {
  AdminHeader,
  AdminLayout,
  AdminSidebar,
  ConfirmationDialog,
  DemoModeBanner,
  DetailDrawer,
  LocalNotice,
} from "./admin-preview-ui";

export default function AdminPreviewWorkspace() {
  const [activeModule, setActiveModule] = useState<AdminModuleId>("overview");
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [demoRevision, setDemoRevision] = useState(0);

  const activeModuleDefinition = ADMIN_MODULES.find((item) => item.id === activeModule) ?? ADMIN_MODULES[0];
  const navigate = useCallback((id: AdminModuleId) => {
    setActiveModule(id);
    setMobileNavigationOpen(false);
    setDetail(null);
    setNotice(null);
  }, []);
  const openDetail = useCallback((nextDetail: DetailState) => setDetail(nextDetail), []);
  const closeDetail = useCallback(() => setDetail(null), []);
  const closeReset = useCallback(() => setResetOpen(false), []);
  useEffect(() => {
    if (!mobileNavigationOpen) return;
    const sidebar = document.getElementById("admin-preview-navigation");
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const getFocusable = () => Array.from(
      sidebar?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [],
    ).filter((element) => element.getClientRects().length > 0);
    const focusTimer = window.setTimeout(() => getFocusable()[0]?.focus(), 0);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileNavigationOpen(false);
        return;
      }
      if (event.key !== "Tab" || !sidebar) return;
      const focusable = getFocusable();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [mobileNavigationOpen]);
  const resetDemo = useCallback(() => {
    setDemoRevision((revision) => revision + 1);
    setResetOpen(false);
    setDetail(null);
    setNotice("Demo view reset locally. No records, settings or backend data were changed.");
  }, []);

  return (
    <AdminLayout
      sidebarCollapsed={sidebarCollapsed}
      sidebar={<AdminSidebar modules={ADMIN_MODULES} activeModule={activeModule} onNavigate={navigate} open={mobileNavigationOpen} onClose={() => setMobileNavigationOpen(false)} collapsed={sidebarCollapsed} onToggleCollapse={() => setSidebarCollapsed((current) => !current)} />}
      header={<AdminHeader module={activeModuleDefinition} onOpenNavigation={() => setMobileNavigationOpen(true)} onReset={() => setResetOpen(true)} onNavigate={navigate} navigationOpen={mobileNavigationOpen} />}
    >
      <DemoModeBanner />
      {notice && <LocalNotice message={notice} onDismiss={() => setNotice(null)} />}
      <AdminModuleView
        key={demoRevision}
        module={activeModuleDefinition}
        onNavigate={navigate}
        onOpenDetail={openDetail}
        onNotice={setNotice}
      />
      <DetailDrawer open={detail !== null} title={detail?.title ?? "Preview details"} eyebrow={detail?.eyebrow} onClose={closeDetail} footer={detail?.footer}>
        {detail?.content}
      </DetailDrawer>
      <ConfirmationDialog
        open={resetOpen}
        title="Reset the local demo?"
        description="This clears local filters, tabs, drafts and the current preview module state. It does not affect production or any real YaarLink record."
        confirmLabel="Reset local demo"
        onConfirm={resetDemo}
        onClose={closeReset}
        danger
      />
    </AdminLayout>
  );
}
