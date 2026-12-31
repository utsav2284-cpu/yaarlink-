"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  AGENCY_PROJECTS,
  AUDIT_EVENTS,
  BRANDS,
  CAMPAIGNS,
  CREATORS,
  DEAL_STAGES,
  DEALS,
  HEALTH_SERVICES,
  NOTIFICATIONS,
  REPORTS,
  ROLES,
  SECURITY_SESSIONS,
  USERS,
  type AdminModuleDefinition,
} from "./admin-preview-data";
import { AdminIcon, InteractiveChart, StatusBadge, type IconName } from "./admin-preview-ui";
import styles from "./admin-preview.module.css";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "Y";
}

function VisualAvatar({ name, small = false }: { name: string; small?: boolean }) {
  return <span className={`${styles.visualAvatar} ${small ? styles.visualAvatarSmall : ""}`} aria-hidden="true">{initials(name)}</span>;
}

function SignatureShell({ id, eyebrow, title, description, children, className = "" }: { id: AdminModuleDefinition["id"]; eyebrow: string; title: string; description: string; children: ReactNode; className?: string }) {
  return (
    <section className={`${styles.signature} ${className}`} data-signature={id} aria-label={title}>
      <div className={styles.signatureIntro}><p className={styles.signatureEyebrow}><AdminIcon name="sparkles" />{eyebrow}</p><h2>{title}</h2><p>{description}</p></div>
      <div className={styles.signatureContent}>{children}</div>
    </section>
  );
}

function ProgressRing({ value, label }: { value: number; label: string }) {
  return <div className={styles.progressRing}><svg viewBox="0 0 120 120" role="img" aria-label={`${label}: ${value}% synthetic`}><circle cx="60" cy="60" r="48" className={styles.progressRingTrack} /><circle cx="60" cy="60" r="48" pathLength="100" strokeDasharray={`${value} 100`} className={styles.progressRingValue} transform="rotate(-90 60 60)" /><text x="60" y="58" textAnchor="middle" className={styles.progressRingNumber}>{value}%</text><text x="60" y="76" textAnchor="middle" className={styles.progressRingLabel}>synthetic</text></svg></div>;
}

function ProgressLine({ value }: { value: string }) {
  return <span className={styles.visualProgress} style={{ "--progress": value } as CSSProperties}><i /><b>{value}</b></span>;
}

export function ModuleSignature({ definition }: { definition: AdminModuleDefinition }) {
  switch (definition.id) {
    case "overview":
      return null;
    case "creators":
      return <SignatureShell id={definition.id} eyebrow="People / living directory" title="A directory with a human pulse." description="A synthetic constellation of creators, niches and audience signals—not just another list."><div className={styles.creatorSignalGrid}>{CREATORS.slice(0, 4).map((creator) => <article className={styles.creatorSignalCard} key={creator.id}><div><VisualAvatar name={creator.name} /><span className={styles.signalVerified}>{creator.verified ? <AdminIcon name="check" /> : <AdminIcon name="clock" />}</span></div><h3>{creator.name}</h3><p>{creator.handle} · {creator.niche}</p><span><strong>{creator.followers}</strong><small>followers</small></span><StatusBadge status={creator.status} /></article>)}</div></SignatureShell>;
    case "campaigns":
      return <SignatureShell id={definition.id} eyebrow="Campaigns / visual pipeline" title="From first brief to final story." description="A synthetic campaign pipeline that makes budget, ownership and lifecycle easy to scan."><div className={styles.campaignPipeline}>{["Brief", "Review", "Live", "Complete"].map((stage, index) => <div className={styles.pipelineStage} key={stage}><span>{String(index + 1).padStart(2, "0")}</span><p>{stage}</p><div>{CAMPAIGNS.filter((campaign) => index === 0 ? campaign.lifecycle === "draft" : index === 1 ? campaign.lifecycle === "review" : index === 2 ? campaign.lifecycle === "live" : campaign.lifecycle === "completed").slice(0, 2).map((campaign) => <article key={campaign.id}><strong>{campaign.title}</strong><small>{campaign.brand} · {campaign.budget}</small></article>)}{index === 0 && !CAMPAIGNS.some((campaign) => campaign.lifecycle === "draft") && <span className={styles.pipelineEmpty}>No draft briefs</span>}</div></div>)}</div></SignatureShell>;
    case "deals":
      return <SignatureShell id={definition.id} eyebrow="Collaborations / deal flow" title="Every agreement has a next step." description="A seven-stage synthetic lifecycle, from the first application to a completed collaboration."><div className={styles.dealFlowSignature}>{DEAL_STAGES.map((stage, index) => <div key={stage} className={index === 4 ? styles.dealFlowCurrent : ""}><span>{index + 1}</span><strong>{stage}</strong>{index < DEAL_STAGES.length - 1 && <i />}</div>)}</div><div className={styles.dealSignalStrip}><VisualAvatar name={DEALS[0].creator} small /><div><strong>{DEALS[0].creator} × {DEALS[0].brand}</strong><small>{DEALS[0].campaign} · {DEALS[0].fee}</small></div><StatusBadge status={DEALS[0].stage} /></div></SignatureShell>;
    case "brands":
      return <SignatureShell id={definition.id} eyebrow="Brands / partner network" title="Partners behind the work." description="Synthetic brand profiles and campaign activity, arranged as a connected partner network."><div className={styles.brandNetwork}><div className={styles.brandNetworkCore}><AdminIcon name="brands" /><strong>Brand network</strong><small>6 synthetic partners</small></div><div className={styles.brandNetworkCards}>{BRANDS.slice(0, 3).map((brand) => <article key={brand.id}><VisualAvatar name={brand.name} small /><div><strong>{brand.name}</strong><small>{brand.category}</small></div><StatusBadge status={brand.status} /></article>)}</div></div></SignatureShell>;
    case "agency":
      return <SignatureShell id={definition.id} eyebrow="Agency / delivery board" title="Delivery, with ownership in view." description="A synthetic project board for clients, milestones, team responsibilities and delivery health."><div className={styles.agencySignalBoard}>{AGENCY_PROJECTS.slice(0, 3).map((project) => <article key={project.id}><div><StatusBadge status={project.health} /><AdminIcon name="briefcase" /></div><h3>{project.name}</h3><p>{project.client}</p><ProgressLine value={project.delivery} /><small>{project.milestone} · {project.due}</small></article>)}</div></SignatureShell>;
    case "users":
      return <SignatureShell id={definition.id} eyebrow="Users / role constellation" title="Different roles. One workspace." description="A synthetic view of creator, brand and admin roles with account context."><div className={styles.roleSignalGrid}>{([{ role: "Creator", icon: "creators" as IconName, tone: "green" }, { role: "Brand", icon: "brands" as IconName, tone: "sun" }, { role: "Admin team", icon: "shield" as IconName, tone: "terracotta" }]).map((group) => { const count = group.role === "Admin team" ? USERS.filter((user) => ["Admin", "Moderator"].includes(user.role)).length : USERS.filter((user) => user.role === group.role).length; return <article className={styles[`roleSignal-${group.tone}`]} key={group.role}><span><AdminIcon name={group.icon} /></span><strong>{count}</strong><h3>{group.role}</h3><p>Synthetic role examples</p><div>{USERS.filter((user) => group.role === "Admin team" ? ["Admin", "Moderator"].includes(user.role) : user.role === group.role).slice(0, 3).map((user) => <VisualAvatar key={user.id} name={user.name} small />)}</div></article>; })}</div></SignatureShell>;
    case "reports":
      return <SignatureShell id={definition.id} eyebrow="Moderation / priority queue" title="Context before action." description="A priority-based synthetic review queue. Every case remains read-only in this preview."><div className={styles.prioritySignalList}>{REPORTS.slice(0, 3).map((report) => <article key={report.id}><span className={styles.prioritySignalRank}>{report.priority === "high" ? "01" : report.priority === "medium" ? "02" : "03"}</span><div><strong>{report.caseId}</strong><p>{report.category} · {report.reportedAccount}</p></div><StatusBadge status={report.priority} /><StatusBadge status={report.status} /></article>)}</div></SignatureShell>;
    case "analytics":
      return <SignatureShell id={definition.id} eyebrow="Analytics / signal studio" title="See the shape of growth." description="Synthetic marketplace signals with interactive charts and clearly labelled values."><div className={styles.analyticsSignal}><InteractiveChart values={[36, 44, 40, 55, 62, 58, 68]} labels={["W1", "W2", "W3", "W4", "W5", "W6", "W7"]} label="Synthetic marketplace signal overview" /><ProgressRing value={92} label="Synthetic on-time delivery" /></div></SignatureShell>;
    case "roles":
      return <SignatureShell id={definition.id} eyebrow="Access / layered permissions" title="Access, clearly layered." description="Proposed roles and read-only versus management permissions. No assignments are connected."><div className={styles.accessSignalGrid}>{ROLES.map((role) => <article key={role.id}><span><AdminIcon name={role.id === "auditor" ? "eye" : role.id === "super-admin" ? "shield" : "user"} /></span><div><h3>{role.name}</h3><p>{role.access}</p></div><StatusBadge status={role.access} /></article>)}</div></SignatureShell>;
    case "security":
      return <SignatureShell id={definition.id} eyebrow="Security / proposed controls" title="Security without false assurance." description="A clean synthetic security overview. MFA and sessions are proposed UI, not verified configuration."><div className={styles.securitySignal}><div className={styles.securityShieldVisual}><span><AdminIcon name="shield" /></span><strong>Proposed</strong><small>Not verified</small></div><div className={styles.securitySignalList}>{SECURITY_SESSIONS.slice(0, 2).map((session) => <div key={session.id}><AdminIcon name="lock" /><span><strong>{session.device}</strong><small>{session.lastActive}</small></span><StatusBadge status={session.status} /></div>)}</div></div></SignatureShell>;
    case "audit":
      return <SignatureShell id={definition.id} eyebrow="Audit / activity timeline" title="A trail of synthetic context." description="Searchable synthetic events with actor, target and timestamp detail. No live audit stream."><div className={styles.auditSignalTimeline}>{AUDIT_EVENTS.slice(0, 4).map((event) => <article key={event.id}><span className={styles.auditSignalDot} /><div><strong>{event.event}</strong><p>{event.admin} · {event.target}</p></div><time>{event.timestamp}</time></article>)}</div></SignatureShell>;
    case "notifications":
      return <SignatureShell id={definition.id} eyebrow="Notifications / delivery flow" title="Signals, without the noise." description="Synthetic notification categories and delivery states. No email or WhatsApp message is sent."><div className={styles.notificationSignalFlow}><div><span><AdminIcon name="clock" /></span><strong>Queued</strong><small>Local fixture</small></div><i /><div><span><AdminIcon name="mail" /></span><strong>Delivered</strong><small>Simulated only</small></div><i /><div><span><AdminIcon name="alert" /></span><strong>Failed</strong><small>Example state</small></div></div><div className={styles.notificationSignalList}>{NOTIFICATIONS.slice(0, 2).map((notification) => <div key={notification.id}><strong>{notification.title}</strong><StatusBadge status={notification.status} /></div>)}</div></SignatureShell>;
    case "settings":
      return <SignatureShell id={definition.id} eyebrow="Settings / local drafts" title="Your workspace, thoughtfully organised." description="General, branding, marketplace, communication, regional and operational preferences—kept local."><div className={styles.settingsSignal}><div className={styles.settingsBrandCard}><span>Y</span><div><strong>YaarLink Demo</strong><small>Paper · Cream · Leaf · Sun</small></div></div><div className={styles.settingsSwatches}>{[["#fffbf1", "Paper"], ["#fff4de", "Cream"], ["#17452e", "Leaf"], ["#c7431f", "Terracotta"], ["#ffc53d", "Sun"]].map(([color, label]) => <span key={label}><i style={{ background: color }} />{label}</span>)}</div></div></SignatureShell>;
    case "health":
      return <SignatureShell id={definition.id} eyebrow="System health / simulated orbit" title="Clarity without a live check." description="Every indicator is simulated. No infrastructure, credentials, queues or services are inspected."><div className={styles.healthSignalOrbit}><div className={styles.healthOrbitCore}><span><AdminIcon name="health" /></span><strong>Simulated</strong><small>0 real checks</small></div><div className={styles.healthSignalList}>{HEALTH_SERVICES.slice(0, 4).map((service) => <div key={service.name}><span><i />{service.name}</span><StatusBadge status={service.status} /></div>)}</div></div></SignatureShell>;
  }
}
