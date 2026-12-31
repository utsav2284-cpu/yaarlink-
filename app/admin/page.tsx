"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { adminAuth, adminRpc } from "@/lib/admin-supabase";
import {
  AdminIcon,
  AdminShell,
  ConfirmationDialog,
  DetailDrawer,
  EmptyState,
  Feedback,
  LoadingSkeleton,
  PageHeading,
  QueueTable,
  SearchInput,
  SectionCard,
  StatCard,
  StatusBadge,
  Tabs,
} from "@/frontend/components/admin/admin-ui";
import {
  CAMPAIGN_TABS,
  CREATOR_TABS,
  QUEUE_ROW_LIMIT,
  queueCounts,
  filterQueue,
  recordFields,
  recordSubtitle,
  recordTitle,
  tabLabel,
  textValue,
  decisionValidationError,
  type AdminRow,
  type AdminSection,
  type ReviewAction,
  type ReviewKind,
} from "@/frontend/components/admin/admin-review";
import styles from "@/frontend/components/admin/admin.module.css";

const REVIEW_SUCCESS = "Review saved in the selected marketplace database. Public visibility depends on the app using this same database and the record meeting listing requirements.";

export default function AdminControlCenter() {
  const router = useRouter();
  const production = process.env.NEXT_PUBLIC_VERCEL_ENV === "production";
  const [ready, setReady] = useState(false);
  const [assuranceVerified, setAssuranceVerified] = useState(false);
  const [section, setSection] = useState<AdminSection>("Overview");
  const [creators, setCreators] = useState<AdminRow[]>([]);
  const [campaigns, setCampaigns] = useState<AdminRow[]>([]);
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AdminRow | null>(null);
  const [kind, setKind] = useState<ReviewKind>("creator");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [queuesReady, setQueuesReady] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [pendingAction, setPendingAction] = useState<ReviewAction | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [sessionBlocked, setSessionBlocked] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const registrationComplete = useRef(false);

  const load = useCallback(async () => {
    if (!registrationComplete.current) {
      setSessionBlocked(true);
      setLoading(false);
      setQueuesReady(false);
      setErr((current) => current || "Secure session registration is required before marketplace review.");
      return;
    }
    setLoading(true);
    setErr("");
    setMsg("");
    setSelected(null);
    setPendingAction(null);
    setReason("");
    try {
      const [creatorResult, campaignResult] = await Promise.all([
        adminRpc("marketplace_review_queue", { p_kind: "creator" }),
        adminRpc("marketplace_review_queue", { p_kind: "campaign" }),
      ]);
      if (creatorResult.error || campaignResult.error) {
        setCreators([]);
        setCampaigns([]);
        setSelected(null);
        setQueuesReady(false);
        setErr("Marketplace review is unavailable. The marketplace database or review permissions are not configured.");
      } else {
        setCreators((creatorResult.data ?? []) as AdminRow[]);
        setCampaigns((campaignResult.data ?? []) as AdminRow[]);
        setQueuesReady(true);
        setErr("");
      }
    } catch {
      setCreators([]);
      setCampaigns([]);
      setSelected(null);
      setQueuesReady(false);
      setErr("Could not load the marketplace review queues. Check the admin configuration and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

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
          setSessionBlocked(true);
          setReady(true);
          setQueuesReady(false);
          setErr("Unable to register this admin session. Access remains denied; contact an administrator.");
          setLoading(false);
          return;
        }
        registrationComplete.current = true;
        setSessionBlocked(false);
        setReady(true);
        await load();
      } catch {
        if (!cancelled) {
          registrationComplete.current = false;
          setSessionBlocked(true);
          setReady(true);
          setQueuesReady(false);
          setLoading(false);
          setErr("Cannot connect to admin authentication. Check the admin configuration and try again.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [router, load, authRevision]);

  const filteredCreators = useMemo(() => filterQueue(creators, tab, query), [creators, tab, query]);
  const filteredCampaigns = useMemo(() => filterQueue(campaigns, tab, query), [campaigns, tab, query]);
  const creatorCounts = useMemo(() => queueCounts(creators), [creators]);
  const campaignCounts = useMemo(() => queueCounts(campaigns), [campaigns]);
  const pendingCreators = useMemo(() => creators.filter((row) => textValue(row, "status") === "pending"), [creators]);
  const pendingCampaigns = useMemo(() => campaigns.filter((row) => textValue(row, "status") === "pending"), [campaigns]);

  const activeRows = section === "Creators" ? creators : campaigns;
  const activeFilteredRows = section === "Creators" ? filteredCreators : filteredCampaigns;
  const activeKind: ReviewKind = section === "Creators" ? "creator" : "campaign";
  const activeTabs = section === "Creators" ? CREATOR_TABS : CAMPAIGN_TABS;
  const tabItems = activeTabs.map((id) => ({
    id,
    label: tabLabel(id),
    count: id === "all" ? activeRows.length : activeRows.filter((row) => textValue(row, "status") === id).length,
  }));

  const navigate = (nextSection: AdminSection, nextTab = "all") => {
    setSection(nextSection);
    setTab(nextTab);
    setQuery("");
    setSelected(null);
    setReason("");
    setPendingAction(null);
    setMsg("");
    setErr("");
  };

  const openReview = (row: AdminRow, reviewKind?: ReviewKind) => {
    setKind(reviewKind ?? (section === "Creators" ? "creator" : "campaign"));
    setSelected(row);
    setReason("");
    setPendingAction(null);
    setMsg("");
    setErr("");
  };

  const closeReview = useCallback(() => {
    setSelected(null);
    setReason("");
    setPendingAction(null);
  }, []);
  const closeConfirmation = useCallback(() => {
    if (!deciding) setPendingAction(null);
  }, [deciding]);

  const requestDecision = (action: ReviewAction) => {
    const validationError = decisionValidationError(selected, action, reason);
    if (validationError) {
      setErr(validationError);
      return;
    }
    setErr("");
    setPendingAction(action);
  };

  const act = async () => {
    if (!selected || !pendingAction) return;
    const validationError = decisionValidationError(selected, pendingAction, reason);
    if (validationError) {
      setErr(validationError);
      setPendingAction(null);
      return;
    }
    setDeciding(true);
    setErr("");
    setMsg("");
    const action = pendingAction;
    try {
      const { error } = await adminRpc("marketplace_review_decision", {
        p_kind: kind,
        p_id: String(selected.id),
        p_action: action,
        p_reason: action === "reject" ? reason.trim() : null,
      });
      if (error) {
        setErr("Review could not be completed. Check the record state and your permissions, then try again.");
        setPendingAction(null);
        return;
      }
      setReason("");
      setSelected(null);
      setPendingAction(null);
      await load();
      setMsg(REVIEW_SUCCESS);
    } catch {
      setErr("Review could not be completed. Check your connection and try again.");
      setPendingAction(null);
    } finally {
      setDeciding(false);
    }
  };

  const retryAuthentication = () => {
    registrationComplete.current = false;
    setSessionBlocked(false);
    setReady(false);
    setLoading(true);
    setQueuesReady(false);
    setCreators([]);
    setCampaigns([]);
    setAssuranceVerified(false);
    setErr("");
    setMsg("");
    setAuthRevision((revision) => revision + 1);
  };

  const logout = async () => {
    setLoggingOut(true);
    setErr("");
    try {
      await adminAuth().signOut({ scope: "global" });
      router.replace("/admin/login");
    } catch {
      setErr("Secure logout could not be completed. Check your connection and try again.");
    } finally {
      setLoggingOut(false);
    }
  };

  if (!ready) {
    return <div className={styles.adminExperience} data-admin-experience="true"><div className={styles.sessionState}><div className={styles.sessionStateIcon}><AdminIcon name="shield" /></div><h1>Checking secure session</h1><p>AAL2 verification and admin session registration are required before marketplace review.</p></div></div>;
  }

  const selectedTitle = selected ? recordTitle(selected, kind) : "Review record";
  const canDecide = selected !== null && textValue(selected, "status") === "pending";
  const decisionDescription = selected && pendingAction
    ? `${pendingAction === "approve" ? "Approve" : "Reject"} ${kind === "creator" ? "creator" : "campaign"} “${recordTitle(selected, kind)}”? This decision will be sent to the authenticated marketplace review RPC and recorded in the audit log.`
    : "";

  return (
    <AdminShell
      activeSection={section}
      onNavigate={(nextSection) => navigate(nextSection)}
      onLogout={() => { void logout(); }}
      onRefresh={() => { if (sessionBlocked) retryAuthentication(); else void load(); }}
      production={production}
      assuranceVerified={assuranceVerified}
      refreshing={loading}
      loggingOut={loggingOut}
    >
      <Feedback message={msg} error={err} />
      {loading ? <LoadingSkeleton rows={5} /> : queuesReady ? <>
        {section === "Overview" && <>
          <section className={styles.overviewHero} aria-labelledby="admin-overview-title">
            <div className={styles.heroCopy}>
              <p className={styles.heroEyebrow}><AdminIcon name="sparkles" /> YaarLink / marketplace operations</p>
              <h1 id="admin-overview-title" className={styles.heroTitle}>Thoughtful review.<br /><span className={styles.heroStatement}>Real connections.</span></h1>
              <p className={styles.heroDescription}>Review the creator and campaign records returned by your authenticated marketplace queues. Every decision stays behind the existing server-side authorization and audit controls.</p>
              <div className={styles.heroActions}><button type="button" className={styles.buttonSun} onClick={() => navigate("Creators", "pending")}>Review pending creators<AdminIcon name="arrow" /></button><button type="button" className={styles.buttonGhost} onClick={() => navigate("Campaigns", "pending")}>Review pending campaigns<AdminIcon name="arrow" /></button></div>
              <div className={styles.heroMeta}><span><AdminIcon name="shield" />AAL2 verified</span><span><AdminIcon name="database" />{production ? "Production" : "Preview"} marketplace target</span></div>
            </div>
            <div className={styles.heroPanel} aria-label="Returned queue summary">
              <div className={styles.heroPanelHeader}><span>Returned queue summary</span><AdminIcon name="database" /></div>
              <div className={styles.heroPanelGrid}>
                <div className={styles.heroPanelCard}><strong className={styles.heroPanelValue}>{creatorCounts.pending}</strong><span className={styles.heroPanelLabel}>Pending creators</span></div>
                <div className={styles.heroPanelCard}><strong className={styles.heroPanelValue}>{campaignCounts.pending}</strong><span className={styles.heroPanelLabel}>Pending campaigns</span></div>
                <div className={styles.heroPanelCard}><strong className={styles.heroPanelValue}>{campaignCounts.approved}</strong><span className={styles.heroPanelLabel}>Approved / open campaigns</span></div>
                <div className={styles.heroPanelCard}><strong className={styles.heroPanelValue}>{creatorCounts.returned + campaignCounts.returned}</strong><span className={styles.heroPanelLabel}>Records across both queues</span></div>
              </div>
              <div className={styles.heroPanelFooter}><AdminIcon name="info" /><span>Counts describe only the records returned by each queue, capped at {QUEUE_ROW_LIMIT} rows per queue.</span></div>
            </div>
            <div className={styles.heroFooter}><span><AdminIcon name="sparkles" />Built for careful human review</span><span>Paper · Leaf · Sun · Terracotta</span></div>
          </section>

          <div className={styles.statsGrid}>
            <StatCard label="Creator records" value={creatorCounts.returned} detail={`Returned creator queue · maximum ${QUEUE_ROW_LIMIT} rows`} icon="creators" tone="green" />
            <StatCard label="Pending creators" value={creatorCounts.pending} detail="Awaiting a review decision in the returned queue" icon="clock" tone="sun" />
            <StatCard label="Campaign records" value={campaignCounts.returned} detail={`Returned campaign queue · maximum ${QUEUE_ROW_LIMIT} rows`} icon="campaigns" tone="terracotta" />
            <StatCard label="Pending campaigns" value={campaignCounts.pending} detail="Awaiting approval or rejection in the returned queue" icon="clock" tone="muted" />
          </div>

          <div className={styles.reviewGrid}>
            <SectionCard title="Creator review queue" description={`${creatorCounts.pending} pending of ${creatorCounts.returned} returned creator records`} action={<button type="button" className={styles.filterReset} onClick={() => navigate("Creators", "pending")}>Open queue</button>}>
              {pendingCreators.length ? <div className={styles.reviewCardList}>{pendingCreators.slice(0, 3).map((row) => <button type="button" className={styles.reviewCardRow} key={textValue(row, "id")} onClick={() => { navigate("Creators", "all"); openReview(row, "creator"); }}><span className={styles.reviewCardIcon}><AdminIcon name="creators" /></span><span className={styles.reviewCardCopy}><strong>{recordTitle(row, "creator")}</strong><small>{recordSubtitle(row, "creator")}</small></span><StatusBadge status={textValue(row, "status") || "pending"} /><AdminIcon name="chevron" /></button>)}</div> : <EmptyState title="No pending creators in this queue" description="The returned creator queue has no pending records. You can still browse all returned creators." />}
            </SectionCard>
            <SectionCard title="Campaign review queue" description={`${campaignCounts.pending} pending of ${campaignCounts.returned} returned campaign records`} action={<button type="button" className={styles.filterReset} onClick={() => navigate("Campaigns", "pending")}>Open queue</button>}>
              {pendingCampaigns.length ? <div className={styles.reviewCardList}>{pendingCampaigns.slice(0, 3).map((row) => <button type="button" className={styles.reviewCardRow} key={textValue(row, "id")} onClick={() => { navigate("Campaigns", "all"); openReview(row, "campaign"); }}><span className={styles.reviewCardIcon}><AdminIcon name="campaigns" /></span><span className={styles.reviewCardCopy}><strong>{recordTitle(row, "campaign")}</strong><small>{recordSubtitle(row, "campaign")}</small></span><StatusBadge status={textValue(row, "status") || "pending"} /><AdminIcon name="chevron" /></button>)}</div> : <EmptyState title="No pending campaigns in this queue" description="The returned campaign queue has no pending records. You can still browse all returned campaigns." />}
            </SectionCard>
          </div>
          <p className={styles.queueLimitNote}><AdminIcon name="info" /><span>Queue counts are not platform-wide totals. Each RPC returns at most {QUEUE_ROW_LIMIT} records, with pending records prioritized by the marketplace review query.</span></p>
        </>}

        {section !== "Overview" && <>
          <PageHeading eyebrow={`Marketplace / ${activeKind}`} title={section === "Creators" ? "Creator review" : "Campaign review"} description={section === "Creators" ? "Search and review the creator records returned by the authenticated marketplace queue." : "Search and review the campaign records returned by the authenticated marketplace queue."} actions={<button type="button" className={styles.buttonSecondary} onClick={() => { void load(); }} disabled={loading}><AdminIcon name="refresh" />Refresh queues</button>} />
          <SectionCard title={`${section} records`} description={`Showing ${activeFilteredRows.length} of ${activeRows.length} returned records · queue limit ${QUEUE_ROW_LIMIT} rows`}>
            <div className={styles.queueToolbar}><div className={styles.queueTabs}><Tabs items={tabItems} active={tab} onChange={setTab} label={`${section} status filters`} /></div><div className={styles.queueSearch}><SearchInput value={query} onChange={setQuery} placeholder={`Search ${section.toLowerCase()}…`} label={`Search ${section.toLowerCase()}`} /></div></div>
            <div className={styles.queueSummary}><span><strong>{activeFilteredRows.length}</strong> records in this view</span>{(tab !== "all" || query) && <button type="button" className={styles.filterReset} onClick={() => { setTab("all"); setQuery(""); }}>Reset filters</button>}</div>
            <QueueTable rows={activeFilteredRows} kind={activeKind} onView={openReview} />
          </SectionCard>
          <p className={styles.queueLimitNote}><AdminIcon name="info" /><span>Only records returned by the review RPC are shown. Counts and filters describe this queue window, not the entire marketplace.</span></p>
        </>}
      </> : <SectionCard title="Marketplace review is unavailable" description="The authenticated queue could not be loaded. No synthetic records or substitute actions are shown."><p className={styles.environmentNote}>{err || "Check the selected marketplace database and your review permissions, then try again."}</p><div className={styles.reviewActions}><button type="button" className={styles.buttonPrimary} onClick={() => { if (sessionBlocked) retryAuthentication(); else void load(); }}><AdminIcon name="refresh" />{sessionBlocked ? "Retry secure session" : "Try again"}</button><a className={styles.buttonSecondary} href="/admin/setup">First administrator setup</a></div></SectionCard>}

      <DetailDrawer
        open={selected !== null && pendingAction === null}
        title={selectedTitle}
        eyebrow={`${kind === "creator" ? "Creator" : "Campaign"} · marketplace review`}
        onClose={closeReview}
        footer={selected && <><button type="button" className={styles.buttonSecondary} onClick={closeReview}>Close</button><button type="button" className={styles.buttonDanger} disabled={!canDecide} onClick={() => requestDecision("reject")}>Reject</button><button type="button" className={styles.buttonPrimary} disabled={!canDecide} onClick={() => requestDecision("approve")}>{kind === "creator" ? "Approve creator" : "Approve & publish campaign"}</button></>}
      >
        {selected && <>
          <div className={styles.detailIntro}><div><strong>{recordTitle(selected, kind)}</strong><small>{recordSubtitle(selected, kind)}</small></div><StatusBadge status={textValue(selected, "status") || "unknown"} /></div>
          <dl className={styles.detailList}>{recordFields(selected).map((field) => <div className={styles.detailField} key={field.key}><dt className={styles.detailFieldLabel}>{field.label}</dt><dd className={styles.detailFieldValue}>{field.value}</dd></div>)}</dl>
          <details className={styles.detailRaw}><summary className={styles.detailRawSummary}>Raw queue fields</summary><pre className={styles.detailRawPre}>{JSON.stringify(selected, null, 2)}</pre></details>
          <label className={styles.reviewReason}><span className={styles.reviewReasonLabel}>Rejection reason <span className={styles.reviewReasonHint}>(required only when rejecting)</span></span><span className={styles.reviewReasonHint}>Up to 1,000 characters. The server also validates the reason and current record state.</span><textarea value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} placeholder="Explain why this record should be rejected…" /></label>
          <div className={styles.reviewNote}><AdminIcon name="shield" /><span>Review actions require server-side authorization and a valid pending state. Creator listings must also pass the public profile checks; campaign approval must satisfy its deadline checks.</span></div>
        </>}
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
    </AdminShell>
  );
}
