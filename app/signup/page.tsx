"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLang, type TranslationKey } from "@/frontend/i18n";
import { useSession } from "@/frontend/session-context";
import AuthLayout from "@/frontend/components/auth/AuthLayout";
import { AuthAlert, AuthCheckbox, AuthField, AuthIcon, AuthPrimaryButton } from "@/frontend/components/auth/AuthControls";
import { buildAuthPath, DEFAULT_RETURN_TO, safeReturnTo } from "@/shared/return-to";
import { primaryUserRole, type UserRole } from "@/shared/user-roles";
import { isPasswordCompliant, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/shared/password-policy";
import { sanitizePhoneInput } from "@/shared/phone-input";

type SignupForm = {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
};

type SignupField = "name" | "email" | "phone" | "password" | "confirmPassword" | "legalConsent";
type SignupErrors = Partial<Record<SignupField, TranslationKey>>;

function emailValidationError(value: string): TranslationKey | undefined {
  if (!value.trim()) return "validation.required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return "account.errorInvalidEmail";
  return undefined;
}

function SignupContent() {
  const { t } = useLang();
  const { user } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const formRef = useRef<HTMLFormElement>(null);
  const returnTo = safeReturnTo(searchParams.get("returnTo"));
  const initialRole = primaryUserRole(searchParams.get("role"));
  const [form, setForm] = useState<SignupForm>({ name: "", email: "", phone: "", password: "", role: initialRole });
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<SignupErrors>({});
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  const set = <K extends keyof SignupForm>(key: K, value: SignupForm[K]) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    // Keep signup available when the server-side session state is unknown.
    if (user) router.replace(returnTo);
  }, [returnTo, router, user]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const validationError = (field: SignupField): TranslationKey | undefined => {
    if (field === "name" && !form.name.trim()) return "api.nameRequired";
    if (field === "email") return emailValidationError(form.email);
    if (field === "password") {
      if (!form.password) return "api.passwordRequired";
      if (!isPasswordCompliant(form.password)) return "auth.passwordPolicy";
    }
    if (field === "confirmPassword") {
      if (!confirmPassword) return "validation.required";
      if (confirmPassword !== form.password) return "auth.passwordsDoNotMatch";
    }
    if (field === "legalConsent" && !acceptedLegal) return "auth.legalConsentRequired";
    return undefined;
  };

  const clearFieldError = (field: SignupField) => {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const update = (field: "name" | "email" | "phone" | "password", value: string) => {
    set(field, value);
    clearFieldError(field);
    setErr("");
    if (field === "password" && fieldErrors.confirmPassword) {
      const nextConfirmError = confirmPassword && value !== confirmPassword ? "auth.passwordsDoNotMatch" : undefined;
      setFieldErrors((current) => {
        const next = { ...current };
        if (nextConfirmError) next.confirmPassword = nextConfirmError;
        else delete next.confirmPassword;
        return next;
      });
    }
  };

  const validateOnBlur = (field: SignupField) => {
    const error = validationError(field);
    setFieldErrors((current) => {
      const next = { ...current };
      if (error) next[field] = error;
      else delete next[field];
      return next;
    });
  };

  const errorForStatus = (status: number, code?: string) => {
    if (code === "password_breached") return t("auth.passwordBreached");
    if (code === "password_policy") return t("auth.passwordPolicy");
    if (code === "password_breach_check_unavailable") return t("auth.passwordBreachCheckUnavailable");
    if (code === "legal_consent_required") return t("auth.legalConsentRequired");
    if (status === 400) return t("auth.signupInvalid");
    if (status === 429) return t("auth.tooManyRequests");
    if (status === 503) return t("auth.signupUnavailable");
    return t("auth.signupFailed");
  };

  const requestVerification = async () => {
    if (saving) return;
    if (!acceptedLegal) {
      setFieldErrors((current) => ({ ...current, legalConsent: "auth.legalConsentRequired" }));
      setErr(t("auth.legalConsentRequired"));
      return;
    }
    setErr("");
    setSaving(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Keep the existing payload shape. Password confirmation is a
        // client-side check only and is deliberately not sent to the API.
        body: JSON.stringify({ ...form, legalConsent: acceptedLegal, returnTo }),
      });
      const data = (await res.json().catch(() => null)) as { status?: string; code?: string; field?: string } | null;
      if (!res.ok || data?.status !== "verification_required") {
        if (data?.field === "phone") {
          setFieldErrors((current) => ({ ...current, phone: "account.errorInvalidPhone" }));
        }
        setErr(errorForStatus(res.status, data?.code));
        return;
      }

      // This response is intentionally identical for new and existing email
      // addresses. It never means "account created" by itself.
      setSubmittedEmail(form.email.trim());
      setSent(true);
      setResendSeconds(60);
    } catch {
      setErr(t("auth.signupFailed"));
    } finally {
      setSaving(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const fields: SignupField[] = ["name", "email", "password", "confirmPassword", "legalConsent"];
    const nextErrors: SignupErrors = {};
    fields.forEach((field) => {
      const error = validationError(field);
      if (error) nextErrors[field] = error;
    });
    setFieldErrors(nextErrors);
    const firstInvalid = fields.find((field) => nextErrors[field]);
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    await requestVerification();
  };

  const errorFor = (field: SignupField) => fieldErrors[field] ? t(fieldErrors[field] as TranslationKey) : undefined;

  return (
    <AuthLayout
      size="signup"
      title={t("auth.signupTitle")}
      subtitle={t("auth.signupSub")}
      footer={
        <p className="text-center text-[14px] leading-relaxed text-muted">
          {t("auth.haveAccount")}{" "}
          <Link href={buildAuthPath("/login", { returnTo, role: form.role })} className="inline-flex min-h-11 items-center font-extrabold text-brand-deep underline-offset-4 hover:underline">
            {t("auth.signIn")}
          </Link>
        </p>
      }
    >
      <div className="grid min-w-0 gap-5">
        {returnTo !== DEFAULT_RETURN_TO && <AuthAlert tone="info">{t("authFlow.returnAfterLogin")}</AuthAlert>}
        {sent ? (
          <div className="grid min-w-0 gap-4" aria-live="polite">
            <section role="status" className="rounded-2xl border border-[#bfe3c5] bg-[#f2fbf3] p-5 text-[#17452e]" aria-label={t("auth.checkEmailTitle")}>
              <h2 className="font-display text-[23px] font-semibold">{t("auth.checkEmailTitle")}</h2>
              <p className="mt-2 text-[14px] leading-relaxed">{t("auth.checkEmailBody")}</p>
              <p className="mt-2 break-all text-[15px] font-extrabold text-ink">{submittedEmail}</p>
              <p className="mt-3 text-[13px] leading-relaxed">{t("auth.checkEmailHelp")}</p>
            </section>
            {err && <AuthAlert>{err}</AuthAlert>}
            <div className="grid min-w-0 gap-3">
              <button
                type="button"
                disabled={saving || resendSeconds > 0}
                onClick={requestVerification}
                className="min-h-12 rounded-xl border border-brand bg-brand px-4 py-3 text-[14px] font-extrabold text-paper transition-colors hover:border-brand-deep hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? t("auth.creating") : resendSeconds > 0 ? t("auth.resendIn", { seconds: resendSeconds }) : t("auth.resendVerification")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setErr("");
                  setSent(false);
                }}
                className="min-h-12 rounded-xl border border-line bg-paper/60 px-4 py-3 text-[14px] font-extrabold text-ink transition-colors hover:border-brand"
              >
                {t("auth.editDetails")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid min-w-0 gap-3">
              <div className="grid grid-cols-2 gap-3" role="group" aria-label={t("auth.accountType")}>
                {(["brand", "creator"] as const).map((role) => {
                  const selected = form.role === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        set("role", role);
                        setErr("");
                      }}
                      aria-pressed={selected}
                      disabled={saving}
                      className={`group relative min-w-0 rounded-2xl border p-4 text-left transition-[border-color,box-shadow] duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-brand/70 bg-paper/45 shadow-[0_8px_24px_rgba(169,54,24,0.1),inset_0_1px_0_rgba(255,251,241,0.9),inset_0_0_0_1px_rgba(199,67,31,0.09)]" : "border-paper/60 bg-paper/20 shadow-[inset_0_1px_0_rgba(255,251,241,0.65)] hover:border-brand/40 hover:bg-paper/35"}`}
                    >
                      <span className={`mb-3 grid h-10 w-10 place-items-center rounded-xl border transition-colors ${selected ? "border-brand bg-brand text-paper shadow-[0_5px_14px_rgba(169,54,24,0.2)]" : "border-paper/70 bg-paper/35 text-brand-deep group-hover:bg-paper/55"}`}>
                        <AuthIcon name={role === "brand" ? "store" : "video"} className="h-5 w-5" />
                      </span>
                      <span className="block text-[15px] font-extrabold text-ink">{t(role === "brand" ? "auth.brand" : "auth.creator")}</span>
                      <span className="mt-1 block text-[13px] leading-relaxed text-muted">{t(role === "brand" ? "auth.brandHint" : "auth.creatorHint")}</span>
                      {selected && <span className="absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full bg-brand text-paper shadow-sm" aria-hidden="true"><AuthIcon name="check" className="h-3.5 w-3.5" /></span>}
                    </button>
                  );
                })}
              </div>
              <p className="rounded-xl border border-line/70 bg-cream/55 px-4 py-3 text-[14px] font-semibold leading-relaxed text-muted">
                {t("authFlow.accountBothHint")}
              </p>
            </div>
            <form ref={formRef} onSubmit={submit} noValidate aria-busy={saving} className="grid min-w-0 gap-4">
              <AuthField
                id="signup-name"
                name="name"
                label={t("auth.fullName")}
                placeholder={t("auth.fullNamePlaceholder")}
                icon="user"
                autoComplete="name"
                required
                maxLength={100}
                disabled={saving}
                value={form.name}
                onChange={(value) => update("name", value)}
                onBlur={() => validateOnBlur("name")}
                error={errorFor("name")}
              />
              <AuthField
                id="signup-email"
                name="email"
                label={t("auth.emailAddress")}
                placeholder={t("auth.emailPlaceholder")}
                icon="mail"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                disabled={saving}
                value={form.email}
                onChange={(value) => update("email", value)}
                onBlur={() => validateOnBlur("email")}
                error={errorFor("email")}
              />
              <AuthField
                id="signup-phone"
                name="phone"
                label={t("auth.phoneOptional")}
                placeholder={t("auth.phone")}
                icon="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                disabled={saving}
                value={form.phone}
                onChange={(value) => update("phone", sanitizePhoneInput(value))}
                onBlur={() => validateOnBlur("phone")}
                error={errorFor("phone")}
              />
              <div className="grid min-w-0 gap-4">
                <AuthField
                  id="signup-password"
                  name="password"
                  label={t("auth.password")}
                  placeholder={t("auth.passwordPlaceholder")}
                  password
                  showRequirements
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  maxLength={PASSWORD_MAX_LENGTH}
                  disabled={saving}
                  value={form.password}
                  onChange={(value) => update("password", value)}
                  onBlur={() => validateOnBlur("password")}
                  error={errorFor("password")}
                />
                <AuthField
                  id="signup-confirm-password"
                  name="confirmPassword"
                  label={t("auth.confirmSignupPassword")}
                  placeholder={t("auth.passwordPlaceholder")}
                  password
                  autoComplete="new-password"
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  maxLength={PASSWORD_MAX_LENGTH}
                  disabled={saving}
                  value={confirmPassword}
                  onChange={(value) => {
                    setConfirmPassword(value);
                    clearFieldError("confirmPassword");
                    setErr("");
                  }}
                  onBlur={() => {
                    // Let a pointer click finish before an error changes the form height.
                    window.setTimeout(() => validateOnBlur("confirmPassword"), 0);
                  }}
                  error={errorFor("confirmPassword")}
                />
              </div>
              <AuthCheckbox
                id="signup-legal-consent"
                name="legalConsent"
                autoComplete="off"
                required
                disabled={saving}
                checked={acceptedLegal}
                onChange={(checked) => {
                  setAcceptedLegal(checked);
                  clearFieldError("legalConsent");
                  setErr("");
                }}
                error={errorFor("legalConsent")}
              >
                {t("auth.legalConsentStart")}{" "}
                <Link href="/terms" target="_blank" rel="noreferrer">{t("legal.terms")}</Link>{" "}
                {t("auth.legalConsentAnd")}{" "}
                <Link href="/privacy" target="_blank" rel="noreferrer">{t("legal.privacy")}</Link>
                {t("auth.legalConsentEnd")}
              </AuthCheckbox>
              {err && <AuthAlert>{err}</AuthAlert>}
              <div className="grid min-w-0 gap-2">
                <AuthPrimaryButton loading={saving} loadingLabel={t("auth.creating")} disabled={saving}>
                  {t("auth.signupBtn")}
                </AuthPrimaryButton>
                <p className="text-center text-[13px] leading-relaxed text-muted">{t("auth.signupBtnHint")}</p>
              </div>
            </form>
          </>
        )}
      </div>
    </AuthLayout>
  );
}

export default function SignupPage() {
  const { t } = useLang();
  return (
    <Suspense fallback={<div className="auth-experience grid min-h-screen place-items-center" data-auth-experience role="status">{t("common.loading")}</div>}>
      <SignupContent />
    </Suspense>
  );
}
