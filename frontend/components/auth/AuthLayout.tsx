import type { ReactNode } from "react";
import { Logo } from "@/frontend/components/Logo";
import styles from "./AuthLayout.module.css";

function AuthBackground() {
  return (
    <div className={styles.background} aria-hidden="true">
      <svg
        className={styles.backgroundSvg}
        viewBox="0 0 1440 1000"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <linearGradient id="auth-base" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--color-paper)" />
            <stop offset="0.55" stopColor="var(--color-cream)" />
            <stop offset="1" stopColor="var(--color-blush)" />
          </linearGradient>
          <linearGradient id="auth-brand-ribbon" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="var(--color-brand)" stopOpacity="0.02" />
            <stop offset="0.45" stopColor="var(--color-brand)" stopOpacity="0.16" />
            <stop offset="0.78" stopColor="var(--color-sun)" stopOpacity="0.1" />
            <stop offset="1" stopColor="var(--color-paper)" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="auth-leaf-ribbon" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="var(--color-leaf)" stopOpacity="0.02" />
            <stop offset="0.5" stopColor="var(--color-leaf)" stopOpacity="0.13" />
            <stop offset="1" stopColor="var(--color-leaf-deep)" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id="auth-blush-ribbon" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--color-blush)" stopOpacity="0.08" />
            <stop offset="0.5" stopColor="var(--color-brand)" stopOpacity="0.09" />
            <stop offset="1" stopColor="var(--color-sun)" stopOpacity="0.04" />
          </linearGradient>
          <radialGradient id="auth-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="var(--color-sun)" stopOpacity="0.24" />
            <stop offset="1" stopColor="var(--color-sun)" stopOpacity="0" />
          </radialGradient>
          <filter id="auth-soften" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
          <filter id="auth-soften-small" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="10" />
          </filter>
        </defs>
        <rect width="1440" height="1000" fill="url(#auth-base)" />
        <circle cx="1180" cy="150" r="370" fill="url(#auth-sun-glow)" />
        <circle cx="150" cy="880" r="400" fill="url(#auth-sun-glow)" opacity="0.42" />
        <g className={styles.ribbonBack} filter="url(#auth-soften)">
          <path
            d="M-240 900 C120 720 220 260 660 -100 C950 -330 1250 -160 1580 100"
            fill="none"
            stroke="url(#auth-brand-ribbon)"
            strokeWidth="170"
            strokeLinecap="round"
            opacity="0.58"
          />
          <path
            d="M-200 1040 C180 800 380 560 760 340 C1100 140 1320 220 1600 420"
            fill="none"
            stroke="url(#auth-leaf-ribbon)"
            strokeWidth="140"
            strokeLinecap="round"
            opacity="0.58"
          />
          <path
            d="M-180 620 C180 760 400 500 700 260 C980 40 1250 100 1540 360"
            fill="none"
            stroke="url(#auth-blush-ribbon)"
            strokeWidth="110"
            strokeLinecap="round"
            opacity="0.5"
          />
        </g>
        <g className={styles.ribbonFront} filter="url(#auth-soften-small)">
          <path
            d="M-200 880 C160 700 360 520 700 390 C1040 260 1280 340 1540 540"
            fill="none"
            stroke="var(--color-brand)"
            strokeOpacity="0.13"
            strokeWidth="90"
            strokeLinecap="round"
          />
        </g>
        <g fill="none" strokeLinecap="round">
          <path d="M-100 240 C260 420 480 160 760 40" stroke="var(--color-brand)" strokeOpacity="0.22" strokeWidth="2" />
          <path d="M-120 940 C220 740 420 760 720 520 C1000 300 1240 420 1530 650" stroke="var(--color-sun)" strokeOpacity="0.34" strokeWidth="2.5" />
          <path d="M840 960 C1100 730 1280 760 1510 870" stroke="var(--color-leaf)" strokeOpacity="0.22" strokeWidth="2" />
          <path d="M1080 -60 C1140 180 1320 260 1510 240" stroke="var(--color-sun)" strokeOpacity="0.42" strokeWidth="2" />
        </g>
      </svg>
      <div className={styles.backgroundVeil} />
    </div>
  );
}

function CornerDecorations() {
  return (
    <>
      <svg className={styles.upperCorner} viewBox="0 0 104 72" aria-hidden="true" focusable="false">
        <path className={styles.cornerFill} d="M4 4 H98 V24 H42 L4 58 Z" />
        <path className={styles.cornerLine} d="M4 4 H98 V24" />
        <path className={styles.cornerAccent} d="M42 24 L4 58" />
        <path className={styles.cornerGem} d="M96 18 L102 24 L96 30 L90 24 Z" />
      </svg>
      <svg className={styles.lowerCorner} viewBox="0 0 104 72" aria-hidden="true" focusable="false">
        <path className={styles.cornerFill} d="M4 4 H98 V24 H42 L4 58 Z" />
        <path className={styles.cornerLine} d="M4 4 H98 V24" />
        <path className={styles.cornerAccent} d="M42 24 L4 58" />
        <path className={styles.cornerGem} d="M96 18 L102 24 L96 30 L90 24 Z" />
      </svg>
    </>
  );
}

export default function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  size = "login",
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  size?: "login" | "signup";
}) {
  return (
    <section className={`auth-experience ${styles.experience}`} data-auth-experience aria-labelledby="auth-page-title">
      <AuthBackground />
      <div className={`${styles.cardAssembly} ${size === "signup" ? styles.signupAssembly : ""}`}>
        <CornerDecorations />
        <div className={styles.cardFrame}>
          <div className={styles.card}>
            <div className={styles.cardContent}>
              <Logo className={styles.logo} />
              <header className={styles.heading}>
                <h1 id="auth-page-title" className={styles.title}>{title}</h1>
                <p className={styles.subtitle}>{subtitle}</p>
              </header>
              {children}
              <div className={styles.footer}>{footer}</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
