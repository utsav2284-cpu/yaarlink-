"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { adminAuth, adminRpc } from "@/lib/admin-supabase";
import { adminApi } from "@/frontend/components/admin/admin-api";
import {
  AdminIcon,
  AdminShell,
  ConfirmationDialog,
  DetailDrawer,
  Feedback,
  SectionCard,
} from "@/frontend/components/admin/admin-ui";
import { AdminModuleView, EMPTY_MODULE_FILTERS } from "@/frontend/components/admin/admin-modules";
import {
  adminSectionFromId,
  adminSectionId,
  decisionValidationError,
  recordFields,
  recordSubtitle,
  recordTitle,
  textValue,
  type AdminModuleFilters,
  type AdminModulePayload,
  type AdminRow,
  type AdminSection,
  type ReviewAction,
  type ReviewKind,
} from "@/frontend/components/admin/admin-review";
import { ADMIN_MODULE_DEFINITIONS, type AdminModuleId } from "@/shared/admin-modules";
import styles from "@/frontend/components/admin/admin.module.css";

const initialFilters = () => Object.fromEntries(
  ADMIN_MODULE_DEFINITIONS.map((definition) => [definition.id, { ...EMPTY_MODULE_FILTERS }]),
) as Record<AdminModuleId, AdminModuleFilters>;

export default function AdminControlCenter() {
  const router = useRouter();
  const production = process.env.NEXT_PUBLIC_VERCEL_ENV === "production";
  const [ready, setReady] = useState(false);
  const [assuranceVerified, setAssuranceVerified] = useState(false);
  const [sectionLabel, setSectionLabel] = useState<AdminSection>("Overview");
  const section = adminSectionId(sectionLabel);
  const [queuePayloads, setQueuePayloads] = useState<Partial<Record<"creators" | "campaigns", AdminModulePayload>>>({});
  const [queueLoading, setQueueLoading] = useState(true);
  const [payloads, setPayloads] = useState<Partial<Record<AdminModuleId, AdminModulePayload>>>({});
  const [moduleLoading, setModuleLoading] = useState<Partial<Record<AdminModuleId, boolean>>>({});
  const [moduleErrors, setModuleErrors] = useState<Partial<Record<AdminModuleId, string>>>({});
  const [filters, setFilters] = useState<Record<AdminModuleId, AdminModuleFilters>>(initialFilters);
  const filtersRef = useRef(filters);
  const [selected, setSelected] = useState<AdminRow | null>(null);
  const [selectedReadOnly, setSelectedReadOnly] = useState(false);
  const [kind, setKind] = useState<ReviewKind>("creator");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [deciding, setDeciding] = useState(false);
  const [mutationBusy, setMutationBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<ReviewAction | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [sessionBlocked, setSessionBlocked] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const registrationComplete = useRef(false);

  const updateFilters = useCallback((nextSection: AdminModuleId, next: AdminModuleFilters) => {
    filtersRef.current = { ...filtersRef.current, [nextSection]: next };
    setFilters(filtersRef.current);
  }, []);

  const loadQueues = useCallback(async () => {
    if (!registrationComplete.current) return;
    setQueueLoading(true);

    const loadOne = async (target: "creators" | "campaigns") => {
      try {
        const result = await adminApi<AdminModulePayload>(target);
        if (result.module !== target) throw new Error("Mismatched marketplace queue response");
        setQueuePayloads((current) => ({ ...current, [target]: result }));
      } catch (cause) {
        setQueuePayloads((current) => ({
          ...current,
          [target]: {
            module: target,
            status: "unavailable",
            capability: "unavailable",
            code: "marketplace_not_connected",
            message: cause instanceof Error ? cause.message : "This review queue could not be loaded. Other queues remain available.",
            rows: [],
            data: { queueLimit: 200 },
          },
        }));
      }
    };

    try {
      await Promise.all([loadOne("creators"), loadOne("campaigns")]);
    } finally {
      setQueueLoading(false);
    }
  }, []);

  const loadModule = useCallback(async (target: AdminModuleId, overrideFilters?: AdminModuleFilters) => {
    if (target === "creators" || target === "campaigns") {
      await loadQueues();
      return;
    }
    if (!registrationComplete.current) return;
    const current = overrideFilters ?? filtersRef.current[target] ?? EMPTY_MODULE_FILTERS;
    setModuleLoading((currentState) => ({ ...currentState, [target]: true }));
    setModuleErrors((currentState) => ({ ...currentState, [target]: undefined }));
    try {
      const query = target === "audit"
        ? { q: current.query, action: current.tab === "all" ? "" : current.tab, from: current.from, to: current.to, limit: 50, offset: (current.page - 1) * 50 }
        : target === "analytics" || target === "overview"
          ? { from: current.from, to: current.to }
          : {};
      const result = await adminApi<AdminModulePayload>(target, { query });
      if (result.module !== target) throw new Error("Mismatched admin module response");
      setPayloads((currentState) => ({ ...currentState, [target]: result }));
    } catch (cause) {
      setModuleErrors((currentState) => ({ ...currentState, [target]: cause instanceof Error ? cause.message : "The module could not be loaded." }));
    } finally {
      setModuleLoading((currentState) => ({ ...currentState, [target]: false }));
    }
  }, [loadQueues]);

  useEffect(() => {
    let cancelled = false;
    registrationComplete.current = false;
    void (async () => {
      try {
        const { data: { session }, error: sessionError } = await adminAuth().getSession();
        if (sessionError) throw sessionError;
        if (!session) {
          if (!cancelled) router.replace("/admin/login");
          return;
        }
        const { data: aal, error: aalError } = await adminAuth().mfa.getAuthenticatorAssuranceLevel();
        if (aalError) throw aalError;
        if (aal?.currentLevel !== "aal2") {
          if (!cancelled) router.replace("/admin/mfa");
          return;
        }
        if (cancelled) return;
        setAssuranceVerified(true);
        const { error: registrationError } = await adminRpc("register_my_session");
        if (cancelled) return;
        if (registrationError) {
          registrationComplete.current = false;
          setSessionBlocked(true); setReady(true); setQueueLoading(false);
          setErr("Unable to register this admin session. Access remains denied; contact an administrator.");
          return;
        }
        registrationComplete.current = true;
        setSessionBlocked(false); setReady(true);
        await Promise.all([loadQueues(), loadModule("overview")]);
      } catch {
        if (!cancelled) {
          registrationComplete.current = false;
          setSessionBlocked(true); setReady(true); setQueueLoading(false);
          setErr("Cannot connect to admin authentication. Check the admin configuration and try again.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [router, loadQueues, loadModule, authRevision]);

  const navigate = (nextSection: AdminSection) => {
    setSectionLabel(nextSection);
    setSelected(null); setReason(""); setPendingAction(null); setMsg(""); setErr("");
    const nextId = adminSectionId(nextSection);
    if (nextId === "creators" || nextId === "campaigns") void loadQueues();
    else void loadModule(nextId);
  };

  const refresh = () => {
    if (sessionBlocked) { retryAuthentication(); return; }
    if (section === "creators" || section === "campaigns") void loadQueues();
    else if (section === "overview") void Promise.all([loadQueues(), loadModule("overview")]);
    else void loadModule(section);
  };

  const openReview = (row: AdminRow, reviewKind: ReviewKind, readOnly = false) => {
    setKind(reviewKind); setSelected(row); setSelectedReadOnly(readOnly); setReason(""); setPendingAction(null); setMsg(""); setErr("");
  };
  const closeReview = useCallback(() => { setSelected(null); setSelectedReadOnly(false); setReason(""); setPendingAction(null); }, []);
  const closeConfirmation = useCallback(() => { if (!deciding) setPendingAction(null); }, [deciding]);

  const requestDecision = (action: ReviewAction) => {
    if (selectedReadOnly) { setErr("Preview sample records are read-only. No review decision was sent."); return; }
    const validationError = decisionValidationError(selected, action, reason);
    if (validationError) { setErr(validationError); return; }
    setErr(""); setPendingAction(action);
  };

  const act = async () => {
    if (!selected || !pendingAction || selectedReadOnly) return;
    const validationError = decisionValidationError(selected, pendingAction, reason);
    if (validationError) { setErr(validationError); setPendingAction(null); return; }
    setDeciding(true); setErr(""); setMsg("");
    const action = pendingAction;
    try {
      const result = await adminApi<{ message?: string }>("review", {
        method: "POST",
        body: { action: "decide", kind, id: String(selected.id), decision: action, reason: action === "reject" ? reason.trim() : null },
      });
      setReason(""); setSelected(null); setPendingAction(null);
      setMsg(result.message ?? "Review saved and audited.");
      await loadQueues();
      await loadModule("overview");
    } catch (cause) {
      setErr(cause instanceof Error ? cause.message : "Review could not be completed. Check your connection and try again.");
      setPendingAction(null);
    } finally { setDeciding(false); }
  };

  const runMutation = async (target: AdminModuleId, body: Record<string, unknown>) => {
    setMutationBusy(true); setErr(""); setMsg("");
    try {
      const result = await adminApi<{ message?: string }>(target, { method: "POST", body }) as { message?: string };
      if (result.message) setMsg(result.message);
      await loadModule(target);
      if (target === "reports" || target === "users") await loadModule("overview");
      return result;
    } catch (cause) {
      setErr(cause instanceof Error ? cause.message : "The operation could not be completed.");
      throw cause;
    } finally { setMutationBusy(false); }
  };

  const retryAuthentication = () => {
    registrationComplete.current = false;
    setSessionBlocked(false); setReady(false); setQueueLoading(true);
    setQueuePayloads({}); setAssuranceVerified(false); setErr(""); setMsg("");
    setPayloads({}); setModuleErrors({});
    setAuthRevision((revision) => revision + 1);
  };

  const logout = async () => {
    setLoggingOut(true); setErr("");
    try {
      await adminAuth().signOut({ scope: "global" });
      router.replace("/admin/login");
    } catch { setErr("Secure logout could not be completed. Check your connection and try again."); }
    finally { setLoggingOut(false); }
  };

  if (!ready) {
    return <div className={styles.adminExperience} data-admin-experience="true"><div className={styles.sessionState}><div className={styles.sessionStateIcon}><AdminIcon name="shield" /></div><h1>Checking secure session</h1><p>AAL2 verification and admin session registration are required before the admin workspace opens.</p></div></div>;
  }

  const queuePayload = (target: "creators" | "campaigns"): AdminModulePayload => queuePayloads[target] ?? ({
    module: target,
    status: "empty",
    capability: "unavailable",
    message: "This queue has not loaded yet.",
    rows: [],
    data: { queueLimit: 200 },
  });
  const activePayload = section === "creators" || section === "campaigns" ? queuePayload(section) : payloads[section];
  const activeLoading = section === "creators" || section === "campaigns" ? queueLoading : section === "overview" ? queueLoading || Boolean(moduleLoading.overview) : Boolean(moduleLoading[section]);
  const activeError = section === "creators" || section === "campaigns" ? undefined : moduleErrors[section];
  const selectedTitle = selected ? recordTitle(selected, kind) : "Review record";
  const canDecide = selected !== null && !selectedReadOnly && textValue(selected, "status") === "pending";
  const decisionDescription = selected && pendingAction
    ? `${pendingAction === "approve" ? "Approve" : "Reject"} ${kind === "creator" ? "creator" : "campaign"} “${recordTitle(selected, kind)}”? This decision will be sent to the authenticated marketplace review RPC and recorded in the audit log.`
    : "";

  return <AdminShell
    activeSection={sectionLabel}
    onNavigate={navigate}
    onLogout={() => { void logout(); }}
    onRefresh={refresh}
    production={production}
    assuranceVerified={assuranceVerified}
    refreshing={activeLoading}
    loggingOut={loggingOut}
  >
    <Feedback message={msg} error={err} />
    {sessionBlocked ? <SectionCard title="Secure session registration is required" description={err || "Access remains denied until a current AAL2 admin session is registered."}><button type="button" className={styles.buttonPrimary} onClick={retryAuthentication}>Retry secure session</button><a className={styles.buttonSecondary} href="/admin/setup">First administrator setup</a></SectionCard> : <AdminModuleView
      key={section}
      section={section}
      payload={activePayload}
      loading={activeLoading}
      error={activeError}
      busy={mutationBusy || deciding}
      filters={filters[section] ?? EMPTY_MODULE_FILTERS}
      onFiltersChange={(next) => updateFilters(section, next)}
      onApplyFilters={(next) => { updateFilters(section, next); void loadModule(section, next); }}
      onRetry={refresh}
      onMutation={runMutation}
      onReview={openReview}
      onNavigateModule={(id) => navigate(adminSectionFromId(id))}
    />}

    <DetailDrawer
      open={selected !== null && pendingAction === null}
      title={selectedTitle}
      eyebrow={selectedReadOnly ? "Preview sample · read-only" : `${kind === "creator" ? "Creator" : "Campaign"} · marketplace review`}
      onClose={closeReview}
      footer={selected && <><button type="button" className={styles.buttonSecondary} onClick={closeReview}>Close</button>{!selectedReadOnly && <><button type="button" className={styles.buttonDanger} disabled={!canDecide} onClick={() => requestDecision("reject")}>Reject</button><button type="button" className={styles.buttonPrimary} disabled={!canDecide} onClick={() => requestDecision("approve")}>{kind === "creator" ? "Approve creator" : "Approve & publish campaign"}</button></>}</>}
    >
      {selected && <><div className={styles.detailIntro}><div><strong>{recordTitle(selected, kind)}</strong><small>{recordSubtitle(selected, kind)}</small></div></div><dl className={styles.detailList}>{recordFields(selected).map((field) => <div className={styles.detailField} key={field.key}><dt className={styles.detailFieldLabel}>{field.label}</dt><dd className={styles.detailFieldValue}>{field.value}</dd></div>)}</dl>{selectedReadOnly ? <div className={styles.reviewNote}><AdminIcon name="info" /><span>This is synthetic Preview Sample Data. It is available for interface testing only. No approval, rejection or publishing action is available.</span></div> : <><label className={styles.reviewReason}><span className={styles.reviewReasonLabel}>Rejection reason <span className={styles.reviewReasonHint}>(required only when rejecting)</span></span><span className={styles.reviewReasonHint}>Up to 1,000 characters. The server also validates the reason and current record state.</span><textarea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder="Explain why this record should be rejected…" /></label><div className={styles.reviewNote}><AdminIcon name="shield" /><span>Review actions require server-side authorization and a valid pending state. Creator listings must also pass the public profile checks; campaign approval must satisfy its deadline checks.</span></div></>}</>}
    </DetailDrawer>

    <ConfirmationDialog
      open={pendingAction !== null && selected !== null}
      title={pendingAction === "approve" ? `Approve ${kind}?` : `Reject ${kind}?`}
      description={decisionDescription}
      confirmLabel={pendingAction === "approve" ? "Confirm approval" : "Confirm rejection"}
      danger={pendingAction === "reject"}
      busy={deciding}
      onConfirm={() => { void act(); }}
      onClose={closeConfirmation}
    />
  </AdminShell>;
}
