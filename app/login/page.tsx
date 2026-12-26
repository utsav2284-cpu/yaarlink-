"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLang, type TranslationKey } from "@/frontend/i18n";
import { useSession } from "@/frontend/session-context";
import AuthLayout from "@/frontend/components/auth/AuthLayout";
import { AuthAlert, AuthField, AuthPrimaryButton } from "@/frontend/components/auth/AuthControls";
import { buildAuthPath, DEFAULT_RETURN_TO, safeReturnTo } from "@/shared/return-to";
import { normalizeUserRole } from "@/shared/user-roles";
import { PASSWORD_MAX_LENGTH } from "@/shared/password-policy";

type LoginField = "email" | "password";
type LoginErrors = Partial<Record<LoginField, TranslationKey>>;

function emailValidationError(value: string): TranslationKey | undefined {
  if (!value.trim()) return "validation.required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return "account.errorInvalidEmail";
  return undefined;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useSession();
  const { t, apiErrorKey } = useLang();
  const returnTo = safeReturnTo(searchParams.get("returnTo"));
  const requestedRole = normalizeUserRole(searchParams.get("role"));
  const [form, setForm] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<LoginErrors>({});
  const [errKey, setErrKey] = useState<TranslationKey | "">("");
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    // The session was resolved by the server layout. If that lookup failed,
    // `user` stays empty and the login form remains available, as before.
    if (user) router.replace(returnTo);
  }, [returnTo, router, user]);

  const validationError = (field: LoginField): TranslationKey | undefined => {
    if (field === "email") return emailValidationError(form.email);
    if (!form.password) return "api.passwordRequired";
    return undefined;
  };

  const update = (field: LoginField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setErrKey("");
    setSuccess(false);
  };

  const validateOnBlur = (field: LoginField) => {
    const error = validationError(field);
    setFieldErrors((current) => {
      const next = { ...current };
      if (error) next[field] = error;
      else delete next[field];
      return next;
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const nextErrors: LoginErrors = {
      email: validationError("email"),
      password: validationError("password"),
    };
    setFieldErrors(nextErrors);
    const firstInvalid = (["email", "password"] as const).find((field) => nextErrors[field]);
    if (firstInvalid) {
      document.getElementById(`login-${firstInvalid}`)?.focus();
      return;
    }

    setErrKey("");
    setSuccess(false);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrKey(apiErrorKey(res.status, data?.code, "api.wrongCredentials"));
        return;
      }
      setSuccess(true);
      router.replace(returnTo);
      router.refresh();
    } catch {
      setErrKey("api.network");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthLayout
      title={t("auth.loginTitle")}
      subtitle={t("auth.loginSub")}
      footer={
        <p className="text-center text-[14px] leading-relaxed text-muted">
          {t("auth.newHere")}{" "}
          <Link href={buildAuthPath("/signup", { returnTo, role: requestedRole ?? undefined })} className="inline-flex min-h-11 items-center font-extrabold text-brand-deep underline-offset-4 hover:underline">
            {t("auth.signUp")}
          </Link>
        </p>
      }
    >
      <div className="grid min-w-0 gap-4">
        {returnTo !== DEFAULT_RETURN_TO && <AuthAlert tone="info">{t("authFlow.returnAfterLogin")}</AuthAlert>}
        {success && <AuthAlert tone="success">{t("auth.loginSuccess")}</AuthAlert>}
        {errKey && <AuthAlert>{t(errKey)}</AuthAlert>}
        <form onSubmit={submit} noValidate aria-busy={saving} className="grid min-w-0 gap-4">
          <AuthField
            id="login-email"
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
            error={fieldErrors.email ? t(fieldErrors.email) : undefined}
          />
          <AuthField
            id="login-password"
            name="password"
            label={t("auth.password")}
            placeholder={t("auth.passwordPlaceholder")}
            password
            autoComplete="current-password"
            required
            maxLength={PASSWORD_MAX_LENGTH}
            disabled={saving}
            value={form.password}
            onChange={(value) => update("password", value)}
            onBlur={() => validateOnBlur("password")}
            error={fieldErrors.password ? t(fieldErrors.password) : undefined}
          />
          <div className="flex min-w-0 justify-end">
            <Link href={buildAuthPath("/forgot-password", { returnTo })} className="inline-flex min-h-11 items-center text-[14px] font-bold text-brand-deep underline-offset-4 hover:underline">
              {t("auth.forgotPassword")}
            </Link>
          </div>
          <AuthPrimaryButton loading={saving} loadingLabel={t("auth.loggingIn")} disabled={saving}>
            {t("auth.loginBtn")}
          </AuthPrimaryButton>
        </form>
      </div>
    </AuthLayout>
  );
}

export default function LoginPage() {
  const { t } = useLang();
  return (
    <Suspense fallback={<div className="auth-experience grid min-h-screen place-items-center" data-auth-experience role="status">{t("common.loading")}</div>}>
      <LoginContent />
    </Suspense>
  );
}
