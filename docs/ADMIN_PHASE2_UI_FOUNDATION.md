# Admin Preview — Phase 2 UI Foundation

## Scope and boundary

This document describes the dedicated `/admin-preview` frontend experience. It is a local, synthetic demonstration of the proposed YaarLink operations workspace.

- All records, people, brands, campaigns, deals, sessions, audit events, notifications and health indicators are fictional fixtures.
- The preview does not connect to Production Supabase, a Preview database, authentication, authorization, MFA, API routes, email/WhatsApp providers, payments, escrow or infrastructure.
- Secure `/admin`, `/admin/login` and authentication routes are outside this work and are intentionally unchanged.
- No real moderation, role, account, campaign, notification, settings or security action is performed.
- The root layout retains the single page `<main>` landmark. Public navigation/footer chrome is hidden only while the dedicated admin preview is present.

## Architecture

The preview is organised into small, reusable frontend pieces:

- `app/admin-preview/page.tsx` — route entry only.
- `frontend/components/admin/admin-preview-workspace.tsx` — local navigation, demo reset, detail drawer and dialog state.
- `frontend/components/admin/admin-preview-data.ts` — typed synthetic fixtures and the 15-module registry.
- `frontend/components/admin/admin-preview-ui.tsx` — shared design-system primitives and accessible interaction helpers.
- `frontend/components/admin/admin-preview-modules.tsx` — module-specific synthetic views and local interactions.
- `frontend/components/admin/admin-preview.module.css` — YaarLink palette, responsive layout and component styles.

The implementation uses React, TypeScript and CSS Modules with the existing Tailwind/global foundation. It does not add a charting or UI dependency. Charts are lightweight CSS/SVG visualisations.

## Modules

1. **Overview** — platform summary, creator/brand activity, campaign and collaboration pulse, agency operations, pending reviews, administrative activity, alerts and quick navigation.
2. **Creators** — searchable/filterable directory, audience bands, verification, profile details and synthetic review queue.
3. **Campaigns** — brand, objective, budget, lifecycle, review state and campaign detail preview.
4. **Collaborations & Deals** — application → shortlist → negotiation → agreement → content creation → review → completion, with fees, deliverables, content submission and approval tracking. Payments remain direct arrangements outside YaarLink.
5. **Brands** — directory, business category, location, verification, campaign activity and profile preview.
6. **Agency Management** — client accounts, services, ownership, onboarding, projects, milestones, health, responsibilities and delivery tracking for the future agency model.
7. **Users** — creator/brand/admin roles, account status, registration, search/filtering, details and activity.
8. **Reports & Moderation** — synthetic report queue, categories, priorities, reporter/reported accounts, case details and review history. Actions are disabled.
9. **Analytics** — synthetic marketplace, creator, brand, campaign, collaboration and agency trends with a local date-range selector.
10. **Admin & Roles** — proposed Super Admin, Admin, Moderator, Support and Auditor roles, permission matrix and read-only versus management comparison. No assignments or permissions change.
11. **Security & MFA** — clearly proposed MFA, sessions, devices, password/recovery and login-activity UI. No security configuration is claimed as verified.
12. **Audit Logs** — searchable synthetic activity timeline, actor/category/target/status filters and event detail preview.
13. **Notifications** — sample activity, delivery history and local preference controls. No message is sent.
14. **Settings** — general, branding, marketplace, communication, regional and operational sections with local draft state and disabled save actions.
15. **System Health** — explicitly simulated application, database, API, authentication, email and background-job indicators, warnings and maintenance-mode UI. No health check or infrastructure change occurs.

## Reusable components

`admin-preview-ui.tsx` provides `AdminLayout`, `AdminSidebar`, `AdminHeader`, `PageHeading`, `StatCard`, `StatusBadge`, `SearchInput`, `FilterToolbar`, `DataTable`, `EmptyState`, `DetailDrawer`, `ConfirmationDialog`, `Tabs`, `Pagination`, `SectionCard`, `DemoModeBanner`, `ActivityBars`, `DetailList` and `LocalNotice`.

The shared components use typed props, semantic landmarks, labelled controls, keyboard-operable tabs, Escape-to-close drawers/dialogs, focus trapping/restoration and visible focus styles from the existing global foundation.

## Local interactions

Navigation, search, filters, sorting, pagination, tabs, expandable/detail views, local preference drafts, simulated health feedback and local demo reset are implemented with React state. Reset requires a confirmation dialog and only resets the local preview. Unavailable write actions are disabled and labelled as demo-only.

## Responsive and accessibility review

The layout is reviewed at 1440×1000, 1280×800, 1024×768, 768×1024, 390×844 and 360×800. The sidebar becomes an off-canvas drawer below 1024px. Tables have contained horizontal scrolling, filters stack on small screens, and page-level horizontal overflow is avoided.

## Validation and limitations

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. Browser checks cover all 15 modules at the viewports above plus search, filters, tabs, drawers, dialogs, local preferences and mobile Escape navigation.

This is intentionally a frontend demonstration. It does not implement real data loading, writes, authentication, authorization, notifications, payments, moderation, settings persistence or health checks.

## Recommended next frontend task

Add a reusable synthetic CSV export for directory views, with an explicit local-download label and tests for empty and filtered states. Backend integrations require a separate, explicitly authorised task.
