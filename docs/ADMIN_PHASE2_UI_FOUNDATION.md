# YaarLink Admin — Phase 2 UI Foundation

## Purpose

This phase establishes the visual and interaction foundation for the Admin workspace while the Preview database recovery and Phase 1 security verification remain in progress.

## Route

- UI preview: `/admin-preview`
- Secure admin application: `/admin` (unchanged)
- Admin login: `/admin/login` (unchanged)

## Design system

The preview uses the existing YaarLink palette from `app/globals.css`:

- Paper: `#fffbf1`
- Cream: `#fff4de`
- Ink: `#1c1917`
- Leaf: `#17452e`
- Brand terracotta: `#c7431f`
- Sun accent: `#ffc53d`
- Warm border: `#e9ddc3`

The UI is intentionally editorial and warm rather than a generic blue-gradient SaaS dashboard. It uses the existing Tailwind CSS v4 setup and no additional packages.

## Navigation foundation

- Overview
- Creators
- Campaigns
- Collaborations & Deals
- Brands
- Agency Management
- Users
- Reports & moderation
- Analytics
- Admin & roles
- Security & MFA
- Audit logs
- Notifications
- Settings
- System health

The navigation is responsive, supports a mobile drawer, and keeps the active module visible.

## Preview data and safety

All names, counts, reports, campaigns, collaboration deals, client accounts, projects, charts and statuses shown on `/admin-preview` are synthetic examples. The page does not call Supabase, does not read Production or Preview records, and does not perform writes.

The Collaborations & Deals screen demonstrates the creator-brand lifecycle from application and shortlist through negotiation, delivery and completion. It does not send messages, handle payments, offer escrow or change a real deal.

The Agency Management screen demonstrates client account ownership, service scope and project delivery tracking. It does not create real client records, assign staff, update tasks or issue contracts/invoices.

Modules without an implemented and verified backend are visibly marked as foundation-only. Security/MFA, audit logs, notifications, settings and system health do not claim live status or allow privileged actions.

The existing authenticated `/admin` route, login, MFA, RPCs, session registration and Production/Preview target selection are unchanged.

## Completion criteria for this phase

- Clear shared visual language aligned with the public YaarLink palette.
- Navigation covers the planned Admin modules.
- Responsive desktop and mobile layouts.
- Synthetic datasets are clearly labelled and searchable where applicable.
- Modules without backend integration are explicitly non-operational.
- No database migrations, schema changes or new database credentials are required by this UI.
- Existing application startup uses a unique `SESSION_SECRET` scoped only to this Preview branch; it is not shared with Production.


## Added Phase 2 modules

### Collaborations & Deals
- Collaboration pipeline with synthetic creator, brand, platform and fee examples.
- Workflow progression for applied, shortlisted, negotiation, in-progress and completed stages.
- Next-step labels and visual progress indicators.
- Explicitly excludes payment processing and escrow because those are not part of the current marketplace workflow.

### Agency Management
- Synthetic client account list with service scope, location, account owner and status.
- Project delivery list with service, owner, next milestone and health status.
- Foundation for future CRM, team/task assignment and client delivery operations.

Both additions are UI-only and remain on the preview branch.
