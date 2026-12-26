"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useLang } from "@/frontend/i18n";
import { checkPasswordRequirements } from "@/shared/password-policy";
import styles from "./AuthControls.module.css";

export type AuthIconName = "mail" | "lock" | "user" | "phone" | "eye" | "eyeOff" | "check" | "arrow" | "store" | "video";

export function AuthIcon({ name, className = "h-5 w-5" }: { name: AuthIconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {name === "mail" && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3.5 7 8.5 6 8.5-6" />
        </>
      )}
      {name === "lock" && (
        <>
          <rect x="4" y="10" width="16" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
        </>
      )}
      {name === "user" && (
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
        </>
      )}
      {name === "phone" && (
        <path d="M7.2 3.5 10 8 7.8 10a15.5 15.5 0 0 0 6.2 6.2l2-2.2 4.5 2.8-.8 3a2 2 0 0 1-2.1 1.4C9.4 20.2 3.8 14.6 2.8 6.4a2 2 0 0 1 1.4-2.1Z" />
      )}
      {name === "eye" && (
        <>
          <path d="M2.5 12S5.5 5.5 12 5.5 21.5 12 21.5 12 18.5 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
      {name === "eyeOff" && (
        <>
          <path d="m4 4 16 16" />
          <path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 9.5 6 9.5 6a17.6 17.6 0 0 1-3 3.5M6.6 8A16.9 16.9 0 0 0 2.5 12S5.5 18 12 18c1.2 0 2.2-.2 3.2-.6" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </>
      )}
      {name === "check" && <path d="m5 12.5 4.5 4.5L19 7" strokeWidth="2.5" />}
      {name === "arrow" && <path d="M4 12h15m-6-6 6 6-6 6" />}
      {name === "store" && (
        <>
          <path d="M4 10v10h16V10M3 4h18l-1 6a3 3 0 0 1-5 1 3 3 0 0 1-6 0 3 3 0 0 1-5-1Z" />
          <path d="M9 20v-5h6v5" />
        </>
      )}
      {name === "video" && (
        <>
          <rect x="3" y="6" width="13" height="12" rx="2" />
          <path d="m16 10 5-3v10l-5-3Z" />
        </>
      )}
    </svg>
  );
}

type AuthFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name" | "value" | "onChange"> & {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  label: string;
  icon?: AuthIconName;
  password?: boolean;
  showRequirements?: boolean;
  error?: string;
  hint?: string;
};

export function AuthField({
  id,
  name,
  value,
  onChange,
  label,
  icon,
  password = false,
  showRequirements = false,
  error,
  hint,
  className: inputClassName = "",
  type = "text",
  ...inputProps
}: AuthFieldProps) {
  const { t } = useLang();
  const [visible, setVisible] = useState(false);
  const requirements = showRequirements ? checkPasswordRequirements(value) : null;
  const requirementsId = showRequirements ? `${id}-requirements` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  const invalid = Boolean(error) || inputProps["aria-invalid"] === true || inputProps["aria-invalid"] === "true";
  const describedBy = [inputProps["aria-describedby"], hintId, requirementsId, errorId].filter(Boolean).join(" ") || undefined;
  const checklist = requirements
    ? [
        { key: "auth.pwdReqLength" as const, met: requirements.minLength },
        { key: "auth.pwdReqCases" as const, met: requirements.letterCases },
        { key: "auth.pwdReqNumber" as const, met: requirements.number },
        { key: "auth.pwdReqSymbol" as const, met: requirements.symbol },
      ]
    : [];

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      <div className={styles.inputShell} data-invalid={invalid ? "true" : "false"}>
        <AuthIcon name={icon ?? (password ? "lock" : "user")} className={styles.inputIcon} />
        <input
          {...inputProps}
          id={id}
          name={name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          type={password ? (visible ? "text" : "password") : type}
          className={`${styles.input} ${password ? styles.passwordInput : ""} ${inputClassName}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
        {password && (
          <button
            type="button"
            className={styles.toggle}
            onClick={() => setVisible((current) => !current)}
            aria-label={visible ? t("auth.pwdHide") : t("auth.pwdShow")}
            aria-pressed={visible}
            aria-controls={id}
            disabled={inputProps.disabled}
          >
            <AuthIcon name={visible ? "eyeOff" : "eye"} className="h-5 w-5" />
          </button>
        )}
      </div>
      {hint && <p id={hintId} className={styles.hint}>{hint}</p>}
      {requirementsId && (
        <ul id={requirementsId} className={styles.requirements}>
          {checklist.map((item) => (
            <li key={item.key} className={item.met ? styles.requirementMet : styles.requirement}>
              <span className={item.met ? styles.requirementCheckMet : styles.requirementCheck} aria-hidden="true">
                {item.met && <AuthIcon name="check" className="h-3 w-3" />}
              </span>
              {item.met && <span className="sr-only">{t("auth.pwdReqMet")}</span>}
              {t(item.key)}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={errorId} role="alert" className={`${styles.error} border-red-200 bg-red-50 text-red-700`}>
          {error}
        </p>
      )}
    </div>
  );
}

export function AuthCheckbox({
  id,
  name,
  checked,
  onChange,
  error,
  children,
  ...inputProps
}: {
  id: string;
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  children: ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name" | "checked" | "onChange" | "type">) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={styles.checkboxField}>
      <label htmlFor={id} className={styles.checkboxLabel}>
        <input
          {...inputProps}
          id={id}
          name={name}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className={styles.checkbox}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId}
        />
        <span className={styles.checkboxText}>{children}</span>
      </label>
      {error && <p id={errorId} role="alert" className={`${styles.error} border-red-200 bg-red-50 text-red-700`}>{error}</p>}
    </div>
  );
}

export function AuthAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "success" | "info" }) {
  const toneClasses = tone === "success"
    ? "border-[#bfe3c5] bg-[#f2fbf3] text-[#17452e]"
    : tone === "info"
      ? "border-line bg-cream/70 text-muted"
      : "border-red-200 bg-red-50 text-red-700";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`${styles.alert} ${toneClasses}`}>
      {children}
    </div>
  );
}

export function AuthPrimaryButton({
  children,
  loading = false,
  loadingLabel,
  disabled = false,
  className = "",
  type = "submit",
  ...buttonProps
}: {
  children: ReactNode;
  loading?: boolean;
  loadingLabel: string;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "type" | "disabled" | "children">) {
  return (
    <button
      {...buttonProps}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${styles.primaryButton} ${className}`}
    >
      {loading && <span className={styles.spinner} aria-hidden="true" />}
      <span aria-live="polite">{loading ? loadingLabel : children}</span>
      {!loading && <AuthIcon name="arrow" className={styles.buttonArrow} />}
    </button>
  );
}
