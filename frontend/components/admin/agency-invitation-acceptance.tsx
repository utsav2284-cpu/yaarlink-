"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { adminAuth, adminRpc } from "@/lib/admin-supabase";

type Props = { invitationId: string };
type State = "checking" | "missing_token" | "signed_out" | "mfa_required" | "ready" | "accepting" | "accepted" | "error";

const card: CSSProperties = {
  width: "min(100%, 520px)",
  margin: "8vh auto",
  padding: 28,
  border: "1px solid #e5e7eb",
  borderRadius: 18,
  background: "#fff",
  boxShadow: "0 16px 50px rgba(15,23,42,.06)",
  fontFamily: "system-ui,sans-serif",
  color: "#111827",
};
const button: CSSProperties = {
  display: "inline-block",
  padding: "12px 18px",
  borderRadius: 10,
  border: 0,
  background: "#1d4ed8",
  color: "#fff",
  fontWeight: 700,
  textDecoration: "none",
  cursor: "pointer",
};

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function AgencyInvitationAcceptance({ invitationId }: Props) {
  const [state, setState] = useState<State>(() => isUuid(invitationId) ? "checking" : "missing_token");
  const [token, setToken] = useState("");
  const [error, setError] = useState(() => isUuid(invitationId) ? "" : "This invitation link is invalid. Ask the agency owner to send a new invitation.");
  const [agencyId, setAgencyId] = useState("");
  const storageKey = useMemo(() => `yaarlink:agency-invitation:${invitationId}`, [invitationId]);
  const invitationPath = useMemo(() => `/admin/agency-invitation?id=${encodeURIComponent(invitationId)}`, [invitationId]);
  const loginHref = useMemo(() => `/admin/login?next=${encodeURIComponent(invitationPath)}`, [invitationPath]);
  const mfaHref = useMemo(() => `/admin/mfa?next=${encodeURIComponent(invitationPath)}`, [invitationPath]);

  useEffect(() => {
    let cancelled = false;
    if (!isUuid(invitationId)) return () => { cancelled = true; };
    void (async () => {
      try {
        const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const fragmentToken = fragment.get("token") ?? "";
        if (fragmentToken) {
          sessionStorage.setItem(storageKey, fragmentToken);
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
        const storedToken = sessionStorage.getItem(storageKey) ?? "";
        if (!/^[A-Za-z0-9_-]{32,100}$/.test(storedToken)) {
          if (!cancelled) setState("missing_token");
          return;
        }
        if (!cancelled) setToken(storedToken);

        const { data: sessionData, error: sessionError } = await adminAuth().getSession();
        if (sessionError) throw sessionError;
        if (!sessionData.session) {
          if (!cancelled) setState("signed_out");
          return;
        }
        const { data: assurance, error: assuranceError } = await adminAuth().mfa.getAuthenticatorAssuranceLevel();
        if (assuranceError) throw assuranceError;
        if (!cancelled) setState(assurance?.currentLevel === "aal2" ? "ready" : "mfa_required");
      } catch {
        if (!cancelled) {
          setState("error");
          setError("The invitation status could not be checked. Reload this page and try again.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [invitationId, storageKey]);

  async function accept() {
    if (state !== "ready" || !token) return;
    setState("accepting");
    setError("");
    try {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const { data, error: rpcError } = await adminRpc("agency_accept_invitation", {
        p_invitation_id: invitationId,
        p_token_hash: `\\x${hash}`,
      });
      if (rpcError) {
        const message = rpcError.message ?? "";
        if (message.includes("invitation_requires_aal2_mfa")) throw new Error("Your secure MFA session expired. Complete authenticator verification and try again.");
        if (message.includes("invitation_token_invalid") || message.includes("invitation_not_found") || message.includes("invitation_expired")) throw new Error("This invitation is invalid or expired. Ask the agency owner to resend it.");
        if (message.includes("invitation_email_mismatch")) throw new Error("Sign in with the exact email address that received this invitation.");
        throw new Error("The invitation could not be accepted. Confirm that you are signed in with the invited account and try again.");
      }
      if (!data || typeof data !== "object" || Array.isArray(data) || typeof (data as Record<string, unknown>).agency_id !== "string") {
        throw new Error("The invitation service returned an invalid response.");
      }
      setAgencyId(String((data as Record<string, unknown>).agency_id));
      sessionStorage.removeItem(storageKey);
      setToken("");
      setState("accepted");
    } catch (cause) {
      setState("error");
      setError(cause instanceof Error ? cause.message : "The invitation could not be accepted.");
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: "#f6f7fb", padding: 20, display: "grid", alignItems: "start" }}>
      <section style={card}>
        <div style={{ fontWeight: 800, fontSize: 22 }}>YaarLink <span style={{ color: "#2563eb" }}>Agency</span></div>
        <h1 style={{ margin: "24px 0 8px", fontSize: 24 }}>Accept your agency invitation</h1>
        {state === "checking" && <p style={{ color: "#6b7280" }}>Checking the invitation and your secure sign-in…</p>}
        {state === "missing_token" && <p role="alert" style={{ color: "#b91c1c" }}>{error || "The secure invitation token is missing. Open the original email link or request a resend."}</p>}
        {state === "signed_out" && <>
          <p style={{ color: "#4b5563" }}>Sign in with the same confirmed email address that received this invitation. Admin registration is invitation-only.</p>
          <a style={button} href={loginHref}>Sign in to continue</a>
        </>}
        {state === "mfa_required" && <>
          <p style={{ color: "#4b5563" }}>Your invitation is ready. Complete authenticator MFA (AAL2) before accepting it.</p>
          <a style={button} href={mfaHref}>Verify authenticator</a>
        </>}
        {state === "ready" && <>
          <p style={{ color: "#4b5563" }}>Your sign-in and authenticator session are ready. Accepting will add this account to the agency using the role assigned by its inviter.</p>
          <button type="button" style={button} onClick={() => { void accept(); }}>Accept invitation</button>
        </>}
        {state === "accepting" && <p style={{ color: "#6b7280" }}>Accepting invitation…</p>}
        {state === "accepted" && <>
          <p role="status" style={{ color: "#047857" }}>Invitation accepted. You are now a member of the agency.</p>
          <a style={button} href="/admin">Open Admin</a>
          {agencyId && <p style={{ marginTop: 14, fontSize: 12, color: "#6b7280" }}>Agency reference: {agencyId}</p>}
        </>}
        {state === "error" && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
        {(state === "error" || state === "missing_token") && <p style={{ marginTop: 18, color: "#6b7280", fontSize: 13 }}>Ask the agency owner or administrator to resend the invitation if the link has expired or cannot be verified.</p>}
      </section>
    </main>
  );
}
