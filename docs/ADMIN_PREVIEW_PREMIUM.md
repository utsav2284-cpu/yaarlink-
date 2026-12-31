# Premium Admin Preview

## Scope and safety

This is a frontend-only redesign of `/admin-preview`. It preserves the existing synthetic fixtures, local module interactions, TypeScript conventions, and the exact seven-stage collaboration workflow:

**Application → Shortlist → Negotiation → Agreement → Content Creation → Review → Completion**

No Production data, authentication, authorization, RBAC, MFA, API, database, payment/escrow, notification delivery, moderation, settings, or infrastructure action is connected. Secure `/admin` and `/admin/login` routes are unchanged.

## Visual system

- Uses the existing Paper, Cream, Ink, Leaf Green, Terracotta, Sun Yellow, and Warm Border palette; no blue/purple SaaS or dark-neon theme.
- Deep-forest collapsible sidebar, editorial breadcrumb/search header, synthetic notification and profile popovers, and a warm deep-green hero.
- Custom CSS/SVG creator–brand–campaign–deal ecosystem with layered floating cards, orbit lines, perspective, and pointer tilt in the hero. No stock images, WebGL, or heavy 3D engine.
- Animated statistic cards with icons, sparklines, restrained count-up transitions, and hover depth.
- Lightweight SVG line/bar charts with labelled axes, values, synthetic-data labels, hover/focus tooltips, and progress rings. No large chart dependency.
- Staggered page/module entrances, drawer/modal/popover motion, loading-skeleton primitive, and reduced-motion/touch adaptations.

## Module compositions

All 15 modules retain their functional workspace and now have a distinct editorial signature:

1. Overview — ecosystem hero and operational dashboard
2. Creators — creator constellation
3. Campaigns — campaign pipeline
4. Collaborations & Deals — seven-stage deal flow
5. Brands — partner network
6. Agency Management — delivery board
7. Users — role constellation
8. Reports & Moderation — priority review queue
9. Analytics — interactive signal studio
10. Admin & Roles — layered access model
11. Security & MFA — proposed controls and synthetic sessions
12. Audit Logs — synthetic activity timeline
13. Notifications — local delivery flow
14. Settings — local workspace drafts and brand swatches
15. System Health — explicitly simulated service orbit

## Changed components

- `frontend/components/admin/admin-preview-ui.tsx`
- `frontend/components/admin/admin-preview-workspace.tsx`
- `frontend/components/admin/admin-preview-modules.tsx`
- `frontend/components/admin/admin-preview-visuals.tsx` (new)
- `frontend/components/admin/admin-preview.module.css`

Reusable primitives include `AnimatedStatCard`, `DashboardHero`, `FloatingVisual`, `AdminSidebar`, `MotionPageTransition`, `InteractiveChart`, `StatusBadge`, `DataTable`, `FilterToolbar`, `DetailDrawer`, `NotificationPanel`, `ProfileMenu`, `EmptyState`, and `LoadingSkeleton`.

## Screenshots

The captured views are in [`docs/admin-preview-premium/screenshots`](screenshots):

- [Overview — desktop 1440px](screenshots/overview-desktop-1440.png)
- [Overview — mobile 390px](screenshots/overview-mobile-390.png)
- [Overview — tablet 768px](screenshots/overview-tablet-768.png)
- [Creators — desktop 1440px](screenshots/creators-desktop-1440.png)
- [Collaborations & Deals — desktop 1440px](screenshots/collaborations-desktop-1440.png)
- [Agency Management — desktop 1440px](screenshots/agency-desktop-1440.png)
- [Analytics — desktop 1440px](screenshots/analytics-desktop-1440.png)

## Validation

- `npm run lint` — passed
- `npm run typecheck` — passed
- `npm test` — 156 tests passed
- `npm run build` — passed, 35 routes generated
- Playwright responsive/interaction matrix — 15 modules × 6 viewports (1440, 1280, 1024, 768, 390, 360px), 100 checks, no browser errors
- Additional targeted checks — header search, notification/profile popovers, mobile profile access, sidebar collapse, visible-only drawer focus trapping/restoration, chart keyboard tooltips, hero tilt, reduced motion, and responsive overflow checks passed
- Settled axe WCAG audit — all 15 modules at desktop and mobile sizes (30 audits), no color-contrast or tested ARIA/label violations

## Honest limitations

- Every record, metric, notification, role, setting, security state, and health result is synthetic and local to the preview.
- The local production server was inspected at port 3000. Vercel Deployment Protection can redirect unauthenticated preview requests to its login; no protection setting was changed.
- The local homepage can log the existing `DATABASE_URL is required` lister errors while still returning HTTP 200. This is outside the preview-only scope and was not changed.
- No artificial loading delay was added; the skeleton primitive is available for future asynchronous preview states.
