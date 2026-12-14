# Campaign Services Platform — UI component replacement plan

## Goals and guardrails

- Upgrade the visual system with selectively adapted React Bits components and the already-installed `motion` package.
- Keep the current React Router routes, API contracts, query keys, form schemas, permissions, authentication, billing, payment, SMS, notifications, and workflow state machines intact.
- Preserve the existing light workspace theme, dark-green brand, mobile layouts, keyboard support, and `prefers-reduced-motion` behavior.
- Prefer replacing shared visual primitives once over hand-editing dozens of pages independently.
- Keep `react-bits-reference/` as an upstream reference only; production components live in `frontend/src/`.
- Do not overwrite unrelated or pre-existing working-tree changes. Do not change backend code or production data as part of this visual refresh.

## Audit inventory

The app has three UI surfaces:

1. Public site: Home, Services/detail, Portfolio/detail, About, Pricing, Contact, Announcements, Legal, Not Found, and account access pages.
2. Client portal: dashboard, projects, services/request, deliverables, messages, notifications, quotations, invoices, payment history, profile, and support.
3. Operations portal: dashboard, projects/queues/workflows, clients/follow-ups/staff, messages/inbox/revisions, deliverables, quotations/invoices/payments, portfolio/content/announcements, reports, audit, settings, integrations, permissions, and SMS queue.

Shared visual infrastructure includes `Layouts.tsx`, `ui.tsx`, `ui-lib/`, `Toast.tsx`, skeletons, `QueryPanel.tsx`, notification controls, and the existing animation components. `App.tsx` owns lazy routes and auth/role gates. Backend modules and tests cover API, auth/RBAC, finance, notifications, files, workflows, and integrations; these are out of scope for visual replacement.

## Replacement matrix and execution order

| Priority | Existing UI | Replacement / treatment | Scope | Status |
|---|---|---|---|---|
| P0 | Home hero headline | React Bits `BlurText` word reveal | Public home | Done |
| P0 | Home service cards | React Bits `SpotlightCard` restrained spotlight | Public home | Done |
| P1 | Public desktop navigation | Shared animated active indicator with reduced-motion fallback | Public layout | Done |
| P1 | Portfolio featured tile and project grid | Motion layout transitions, staggered entrance, accessible hover/focus states | Public portfolio | Done |
| P1 | Auth brand/form surfaces | Preserve the existing split layout, animated form entrance, field components, validation and submit handlers | Login/register/reset/verify | Reviewed; existing premium motion retained |
| P1 | Client/admin sidebar and mobile drawer | Refine active state, drawer transitions and focus behavior without changing destinations or role filtering | Shared layouts | Done |
| P2 | Dashboard KPI/stat cards and charts | Shared animated stat-card treatment, animated status bars and chart panels; retain values and chart series | Client/admin dashboards | Done (shared cards + admin charts/status bars) |
| P2 | Tables, filters, empty states, dialogs | Upgrade shared primitives (`ui.tsx`) rather than individual data pages | Client/admin pages | Done (DataTable, SectionCard, FilterBar, EmptyState, ConfirmDialog) |
| P2 | Toasts, notification popover, query skeletons | Motion entrance/exit and consistent surfaces; preserve announcements and dismissal | Shared components | Done (Toast, notification popover, skeletons) |
| P3 | Forms and file previews | Preserve existing validation and submission; keep shared focus styling and add reduced-motion-aware attachment preview entrance | All portals | Reviewed; preview polish done |
| P3 | Remaining public pages | Shared hero/section/card patterns, readable step markers, responsive image treatment and contrast-safe motion | Public pages | Done (visual/accessibility pass; API-populated states pending) |

## Implementation batches

### Batch 1 — public navigation and portfolio (current)
- Add an accessible animated active indicator to desktop public navigation.
- Add restrained layout/entrance motion to portfolio feature and project cards.
- Preserve mobile navigation focus trap, Escape behavior, route matching, filters, image URLs, and project links.

### Batch 2 — workspace navigation
- Review and refine admin/client sidebar active states, mobile drawer open/close, focus return, and small-screen ergonomics.
- Keep role-based item visibility and hidden-admin base-path rewriting unchanged.

### Batch 3 — shared data components
- [x] Upgrade shared `StatCard`, `SectionCard`, `DataTable`, `FilterBar`, `EmptyState`, `ConfirmDialog`, `Toast`, notification popover, and skeleton visuals.
- [x] Keep motion decorative; it does not gate actions or alter loading/error semantics.

### Batch 4 — dashboards and page families
- [x] Apply the shared DataTable treatment to admin projects, queues, invoices, payments, inbox, content management and SMS queue, plus client projects, invoices and quotations.
- [x] Apply shared SectionCard treatment to client projects, invoices, messages, deliverables and quotations.
- [x] Add restrained motion to admin dashboard status bars and reporting chart panels; client dashboard inherits shared StatCard, SectionCard and DataTable treatments.
- [x] Add restrained, reduced-motion-aware transitions to bespoke admin broadcast/message panels and conversation entries.
- [x] Add project-selection/conversation transitions to client messaging and card transitions to client service catalogue; preserve existing handlers and API calls.

### Batch 5 — auth, forms, and public page consistency
- [x] Review authentication surfaces; existing split layout, animated card/form entrance, reusable fields, validation and submit handlers already provide the intended treatment, so avoid unnecessary rewrites.
- [x] Check public home, services, portfolio, about, contact, pricing, announcements and legal pages for responsive consistency and WCAG contrast.
- [x] Remove opacity-based route/reveal fades that temporarily washed out foreground colors during animation; retain translate-only motion.
- [x] Improve contrast of decorative step markers and make decorative numbering hidden from assistive technology.
- [x] Add reduced-motion-aware entrance motion to signed attachment image previews without changing signed URL handling.

## Verification gates for every batch

1. TypeScript + production frontend build.
2. Targeted Playwright accessibility and workflow tests where available.
3. Check desktop and narrow mobile breakpoints, keyboard navigation, focus visibility, and reduced motion.
4. Confirm route targets, API calls, form payloads, role gates, payment/billing actions, and notification behavior were not changed.
5. Record environmental test blockers separately (for example, a missing local backend); never report a blocked test as passing.

## Known constraints from the initial audit

- The repository already contains user changes across frontend and backend. These must be preserved.
- `frontend/dist/` currently contains tracked and untracked build output changes; do not clean or reset it.
- The Docker daemon is unavailable in this workspace. For local UI verification, the API can be run directly on `127.0.0.1:8000` against an isolated temporary SQLite database under `/tmp/csp-backend-review/`; this is not the project's persistent PostgreSQL data.
- Latest full E2E run: 73 passed, 4 skipped; administrator dashboard sign-in was flaky on its first desktop attempt but passed on retry. An isolated rerun passed on desktop and mobile (2 passed). The runner command reached its 120-second execution limit after printing the suite summary.
- Latest full public accessibility suite: 52 passed, 4 skipped across desktop and mobile (one worker). No automatically detectable WCAG A/AA violations were reported in the tested routes.
- Final targeted navigation/portfolio/auth/form run: 10 passed, 2 skipped. Production build and `git diff --check` both pass.
- The backend was available on the isolated temporary SQLite database for the final E2E run. No backend source changes were made as part of this UI work.

## Landing page refresh — current work

- [x] Audit existing homepage, public navigation, visual tokens, image assets, and accessibility test coverage.
- [x] Refine homepage hero into the approved light SaaS / deep-green brand direction while retaining API-driven tagline and existing route CTAs.
- [x] Add a clear mobile registration CTA alongside sign-in; preserve the existing accessible drawer, Escape handling, and focus restoration.
- [x] Respect reduced-motion preferences for hero entrance and mobile navigation transitions.
- [x] Refine trust strip into three responsive value propositions with distinct iconography and clearer descriptions.
- [x] Refresh service cards with stronger image labels, category numbering, clearer hierarchy, consistent spacing, visible focus rings, and reduced-motion-aware hover effects.
- [x] Refresh workflow section with a clearer process narrative, stronger step hierarchy, responsive cards, and reduced-motion-aware entrance.
- [x] Refine portfolio cards with clearer service tags, improved image overlays, stronger text contrast, responsive sizing, keyboard focus rings, and reduced-motion-aware hover behavior.
- [x] Refresh newsroom cards with clearer editorial hierarchy, announcement labels, readable summaries, and responsive spacing.
- [x] Refine final CTA with stronger contrast, clearer primary action, responsive button layout, and visible keyboard focus states.
- [x] Run the landing-page static responsive/accessibility review at desktop and mobile breakpoints.
- [x] Re-run homepage WCAG A/AA axe checks on desktop and mobile; both scans report zero automatically detectable violations.
- [x] Verify mobile navigation opens, exposes registration/sign-in links, closes on Escape, restores focus, and does not cause horizontal document overflow.
- [x] Verify desktop public navigation links are keyboard reachable and the homepage exposes a main landmark and primary heading.
- [x] Start the local FastAPI backend on `127.0.0.1:8000` with an isolated temporary SQLite database (no existing project database or production data used).
- [x] Verify backend liveness and database readiness; public services, portfolio, announcements and settings endpoints all return HTTP 200.
- [x] Run homepage and public-route WCAG A/AA checks with the API reachable: 20 Playwright tests passed across desktop and mobile.
- [x] Run the full public accessibility suite: 52 passed, 4 skipped across desktop and mobile.
- [x] Run final full E2E suite: 73 passed, 4 skipped; one transient admin sign-in flake passed on retry and passed again in isolation on desktop/mobile.
- Verification: production TypeScript/Vite build passes; `git diff --check` passes. The temporary database is seeded only with default service/settings data; portfolio and announcements correctly return empty arrays because no records were added.
- Watermelon UI follow-up: `hero-22` was initially adapted, then replaced after the design review identified a generic/template-like appearance. The new `PublicHero.tsx` is a custom editorial hero using the existing AmbientField and FloatingStatusCard components, Motion, local campaign imagery, and a restrained light/forest-green palette. It preserves the API-driven tagline and real Services/Contact routes; no new animation dependency was added.
- Motion and accessibility: the user-requested Aurora treatment now replaces the previous ambient field/orbit. `src/components/animations/Aurora.tsx` exposes `colorStops`, `amplitude`, `blend`, `height`, `speed`, and `glow` props and renders layered CSS radial gradients with slow motion; it avoids a WebGL dependency/canvas loop and disables animation under `prefers-reduced-motion`. The hero uses the requested purple/lime/purple stops. Hero copy avoids opacity-based entrance fades so text remains readable during accessibility scans. Existing lower homepage sections and their API data flows are unchanged.
- Latest hero verification: production TypeScript/Vite build passes; targeted homepage Playwright checks pass (5 passed, 1 desktop-only skip) across desktop and mobile; axe reports no automatically detectable WCAG A/AA violations on the homepage; mobile horizontal overflow check passes; VS Code error diagnostics: 0.
- Environment: Docker daemon is not running, so the Compose PostgreSQL/Redis stack was not started. The local API process uses `/tmp/csp-backend-review/review.db`, not the existing `backend/campaign.db`, `backend/local.db`, or production data. VS Code error diagnostics: 0. Build emitted only existing dependency annotation warnings from Zod.

## Completion tracking

- [x] Repository and route inventory
- [x] Shared component inventory
- [x] Safety boundaries and phased replacement map
- [x] Batch 1 implementation and verification
- [x] Batch 2 implementation and verification
- [x] Batch 3 implementation and verification
- [x] Batch 4 shared-component rollout and bespoke messaging/service views
- [x] Batch 5 authentication review
- [x] Batch 5 public-page contrast/responsive pass and attachment preview polish
- [x] Final responsive/accessibility/workflow regression (73 passed, 4 skipped; transient admin sign-in flake isolated and passed on rerun)