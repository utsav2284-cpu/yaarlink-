"use client";

import Link from "next/link";
import { useLang } from "@/frontend/i18n";

/** The existing path-based YaarLink mark, shared by the header and footer. */
export function BrandMark({ className = "bg-ink" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${className}`}>
      <svg width="24" height="24" viewBox="0 0 64 64" fill="none" focusable="false">
        <path
          d="M16 14 L31 35 L46 14 M31 35 L22.5 50.5 Q18.5 57.5 10.5 55.5"
          stroke="#ffc53d"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="47" cy="19" r="5" fill="#e4572e" />
      </svg>
    </span>
  );
}

export function Logo({
  dark = false,
  compact = false,
  className = "",
  onClick,
}: {
  dark?: boolean;
  compact?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  const { t } = useLang();
  return (
    <Link
      href="/"
      aria-label={t("nav.home")}
      onClick={onClick}
      className={`flex min-w-0 items-center gap-2 ${className}`}
    >
      <BrandMark />
      {!compact && (
        <span
          aria-hidden="true"
          className={`truncate text-[22px] font-extrabold tracking-tight ${dark ? "text-white" : "text-ink"}`}
        >
          yaar<span className={dark ? "text-sun" : "text-brand"}>link</span>
        </span>
      )}
    </Link>
  );
}
