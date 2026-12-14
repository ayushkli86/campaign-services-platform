# Mobile usability audit and remediation plan

**Project:** Campaign Services Platform
**Scope:** Public website, client portal, and admin/operations workspace
**Audit date:** 8 December 2026
**Status:** Audit completed; Phase 1 shared mobile foundation implemented and verified.

## 1. Executive summary

The current interface has responsive breakpoints and some mobile-specific behavior, but it is not consistently designed around phone use. The biggest problems are in the authenticated workspace: its mobile header compresses several desktop controls into one narrow row, data tables still require horizontal scrolling, and the navigation drawer exposes the same long desktop navigation structure. The public pages have a mobile menu and responsive grids, but their large typography, generous section spacing, and content-heavy cards should be tuned for small screens and real touch use.

**Recommendation:** Treat mobile as a distinct interaction layout, not simply the desktop layout at a smaller width. Fix the shared shell and data presentation first, then refine page families, then validate every route on real mobile viewport sizes.

## 2. Audit findings from the current code

### P0 — Workspace header is too crowded on phones

- `src/components/Layouts.tsx` renders a 64px workspace header with the menu button, workspace title, a fixed-width 136px search box, language switcher, and notification control in one row (around lines 619–650).
- At narrow widths, the fixed-width search box competes with the title and utility controls. This makes the header feel cramped and leaves little room for the actual page.
- **Fix:** Rebuild the phone header into a compact two-level or priority-based layout. Keep menu, short page title, and notifications immediately available. Move search into a full-width expandable search panel or a dedicated search row. Put language and less-frequent utilities inside the drawer/account area. Preserve the richer desktop header at `lg` and above.

### P0 — Data tables remain desktop-shaped on mobile

- Shared `DataTable` in `src/components/ui.tsx` sets `min-w-[440px]` and wraps the table in horizontal scrolling (around lines 168–191).
- Hiding secondary columns helps, but the user still has to pan sideways to read records on common 320–430px screens. This is especially awkward for project, invoice, payment, client, queue, and audit lists.
- **Fix:** Add a reusable mobile record-card presentation to `DataTable` (or a shared list/card variant). Show the primary identifier/title, status, key date/amount, and one clear action. Keep the full table for tablet/desktop. Do not silently discard important data; expose secondary fields in the card or its detail view. Retain an explicitly labelled horizontal-table fallback only for genuinely tabular comparison data.

### P0 — Admin workspace navigation is long for mobile

- The mobile drawer in `src/components/Layouts.tsx` reuses the full sidebar, including all visible navigation groups and a user/sign-out footer (around lines 541–593 and 601–616).
- The drawer is scrollable, but it presents a long list of destinations before users can get to the current task. The 18rem drawer also consumes most of a small phone screen.
- **Fix:** Keep the drawer, but add clearer grouped/ collapsible sections, stronger current-page context, and a compact account footer. Prioritize Work, People, Billing, Content, and System. Ensure the drawer has its own scroll area, safe-area padding, and an obvious close action. Avoid hiding access to role-permitted pages.

### P1 — Public pages use desktop-scale spacing and headings at phone widths

- Public section headings commonly start at `text-4xl` and sections use `py-20` or larger, for example `src/public/Home.tsx`, `Pricing.tsx`, `About.tsx`, and `Contact.tsx`.
- This is visually bold but makes mobile pages feel oversized and requires excessive scrolling before users reach useful content or calls to action.
- **Fix:** Use mobile-first type scales (typically 30–36px for major section headings, with fluid scaling where appropriate), tighter vertical rhythm on phones, and keep larger display typography for `sm`/`lg` screens. Preserve readable line-height and comfortable paragraph widths.

### P1 — Public navigation needs more phone ergonomics

- The public header uses a 76px desktop-height row and reveals a full-width expanding menu below it (`src/components/Layouts.tsx`, around lines 146–207).
- The menu has accessible focus handling, Escape support, and a language switcher, which should be retained. The audit should also verify that the open menu fits short landscape screens and that its links remain easy to tap without excessive scrolling.
- **Fix:** Tune the mobile header height and horizontal padding, provide a clear close affordance, account for device safe areas, and ensure menu scrolling is contained when the link list exceeds the viewport.

### P1 — Mobile form ergonomics need a consistent standard

- Shared inputs have a 44px minimum height in `src/index.css`, while some auth and public forms use 52–56px controls. This is generally touch-friendly, but spacing, keyboard types, field grouping, and submit-action placement are not yet verified across all forms.
- **Fix:** Standardize touch targets at 44–48px minimum, use appropriate input types and autocomplete, keep labels visible, use one-column form layouts on phones, and make validation messages wrap without shifting controls off-screen. Keep primary submit actions easy to reach without obscuring fields.

### P1 — Some content cards and detail pages need mobile-specific hierarchy

- Public home/service/about/pricing pages have several card grids and image-led sections. Their grids generally collapse to one column, but card padding, image height, content order, and action placement should be checked on small devices.
- **Fix:** On phones, lead with the title and essential information, avoid oversized decorative image areas, keep actions full-width only when useful, and avoid hover-only information. Keep portfolio flip interactions disabled or replaced with tap-safe content on touch devices.

### P2 — Motion and visual effects need a mobile performance budget

- The site uses Motion animations, scroll reveals, floating elements, and the Aurora background (`src/index.css` and shared components). Reduced-motion support exists, but mobile performance should be measured on mid-range Android devices, not inferred from desktop.
- **Fix:** Reduce or disable decorative continuous animation on narrow screens/low-power devices, avoid large blurred layers while scrolling, lazy-load below-the-fold imagery, and preserve `prefers-reduced-motion` behavior. Do not remove meaningful state feedback.

### P2 — Safe-area and viewport-height behavior needs explicit verification

- The app uses `min-h-screen`, `100svh`, sticky headers, and fixed overlays in different areas. These can behave differently with mobile browser chrome, notches, and the on-screen keyboard.
- **Fix:** Use dynamic/small viewport units where appropriate, include `env(safe-area-inset-*)` padding for fixed/sticky mobile UI, and verify drawers/popovers/forms while the keyboard is open. Prevent fixed controls from covering submit buttons or bottom content.

## 3. Page-family remediation plan

| Area | Mobile experience to deliver | Priority |
|---|---|---|
| Shared public header/footer | Compact header, contained menu scrolling, safe-area spacing, readable footer columns | P1 |
| Home | Shorter hero, visible primary CTA, compact trust strip, stacked service/process cards, image sizing | P1 |
| Services + service detail | One-column service cards, concise feature hierarchy, touch-safe tool tags and CTA placement | P1 |
| Portfolio + detail | One-column cards, usable filters, no hover-dependent content, stable image ratios | P1 |
| Pricing | Readable pricing/quotation cards, clear inclusions, accessible FAQ and CTA | P1 |
| About + Contact | Compact hero, stacked content, form-first mobile layout, tap-to-call/email links | P1 |
| Login/register/reset | Keyboard-safe form layout, correct mobile input types, visible errors and submit state | P1 |
| Client dashboard | Compact stat cards, mobile project cards, prominent pending approvals/payment actions | P0 |
| Client projects/messages/files | Card lists, readable conversation layout, upload/download controls sized for touch | P0 |
| Client quotations/invoices/payments | Card summaries with totals/status/actions; no forced sideways scanning | P0 |
| Admin dashboard/queues/projects | Task-first mobile layout, compact filters, card records and clear primary actions | P0 |
| Admin clients/staff/follow-ups | Search/filter panel that collapses cleanly, record cards, action menus that fit viewport | P0 |
| Admin billing/reports/audit/settings | Mobile summaries and stacked forms; use horizontal scroll only where comparison requires it | P0 |

## 4. Recommended implementation phases

### Phase 0 — Baseline and route inventory

1. Capture the current experience at 320×700, 360×800, 390×844, 430×932, and 768×1024.
2. Test both public and authenticated roles: client, staff/manager, and admin/super-admin where permitted.
3. Record horizontal overflow, clipped content, inaccessible controls, sticky/fixed overlap, and long-scroll friction by route.
4. Save baseline screenshots and a route-by-route issue list before changing shared components.

### Phase 1 — Shared mobile foundation (highest impact)

1. Redesign `WorkspaceShell` mobile header and search interaction.
2. Improve mobile navigation drawer grouping, safe areas, close behavior, and scroll containment.
3. Add mobile card rendering to shared `DataTable`, preserving all essential row information.
4. Establish shared mobile spacing, heading, form, and touch-target tokens in `src/index.css` and shared UI components.
5. Keep desktop layouts and existing API/data behavior unchanged.

### Phase 2 — Client and admin task workflows

1. Convert the most-used lists to mobile-first cards: projects, queues, clients, invoices, quotations, payments, deliverables, and follow-ups.
2. Rework dashboard stat and action layouts so priority tasks appear before secondary analytics.
3. Improve messages, project detail, uploads, filters, and multi-field forms for thumb use.
4. Ensure important actions are visible without relying on hover or tiny icon-only buttons.

### Phase 3 — Public website polish

1. Tune mobile hero typography, section spacing, image crops, and card density.
2. Optimize services, portfolio, pricing, about, contact, announcements, and legal pages.
3. Keep the public site's visual identity, animation character, and desktop composition intact while making phone layouts more direct.

### Phase 4 — Performance, accessibility, and regression

1. Profile real mobile rendering and scrolling; reduce expensive decorative effects where they affect responsiveness.
2. Verify keyboard, screen-reader names, focus order, contrast, reduced motion, and 44–48px touch targets.
3. Test portrait and landscape, browser chrome, safe areas, and open keyboard states.
4. Run the full Playwright suite and add a mobile test for every route family and critical authenticated workflow.

## 5. Mobile acceptance criteria

- No unintended document-level horizontal scrolling at 320px, 360px, 390px, or 430px viewport widths.
- No clipped page titles, buttons, menus, dialogs, charts, form fields, or notification popovers.
- All primary actions have at least a 44×44px touch target; adjacent actions have enough separation to avoid accidental taps.
- Lists are readable as cards on phones; essential fields remain available without sideways scrolling.
- Forms remain usable with the virtual keyboard open; labels and validation errors remain visible.
- Navigation opens/closes reliably, contains its own scrolling, restores focus, and does not trap the user outside the page.
- No action depends on hover; status and important information are not conveyed by color alone.
- Reduced-motion preferences are respected and mobile animation does not cause jank on a mid-range Android device.
- Desktop layout, permissions, API contracts, calculations, and existing workflow behavior remain unchanged.

## 6. Test plan to add

The existing Playwright setup already has desktop Chromium and Pixel 7 mobile projects. Current mobile checks include the public menu, homepage overflow, auth-page overflow, and a client project-list card test. Coverage is not yet comprehensive: the public overflow test checks only `/`, and there is no broad authenticated admin mobile route matrix.

Add tests for:

- Every public route at 320px and 390px, checking document overflow and key CTA visibility.
- Workspace header controls at 320px and 360px, including search expansion and notification popover positioning.
- Drawer scrolling, Escape/outside close, focus restoration, and safe-area/viewport fit.
- Client and admin list pages verifying mobile cards render and tables are hidden where intended.
- Forms with the mobile keyboard/viewport resized, long validation messages, and full-width primary actions.
- Project detail, messages, upload/download, quotation approval, invoice/payment, and queue actions.
- Screenshot comparisons for representative routes at phone, tablet, and desktop sizes.

## 7. Out of scope / safeguards

- No backend, database, authentication, authorization, payment, billing calculation, or API-contract changes are required for this work.
- Do not remove desktop functionality or hide role-permitted navigation just to simplify mobile layouts.
- Do not solve every table by shrinking text or forcing horizontal scrolling.
- Preserve the existing English/Nepali language switcher and verify both scripts on mobile; avoid letter-spacing changes that damage Devanagari rendering.
- Preserve reduced-motion accessibility and the current visual identity.
- Make changes in small, testable batches and avoid overwriting unrelated work in the shared workspace.

## 8. Recommended first implementation batch

Start with **Phase 1**: the authenticated mobile header, navigation drawer, shared `DataTable` mobile cards, and shared spacing/touch standards. These shared changes will improve the largest number of screens at once. Then validate the client dashboard/projects and admin dashboard/projects/queues on Pixel-sized viewports before proceeding to the rest of the route families.

## 9. Phase 1 implementation record — 8 December 2026

**Completed in this batch:**

- Workspace header now uses a compact phone layout: menu, page title, dedicated search toggle, and notifications. Search expands into its own full-width row; desktop search and utility controls remain in the desktop header.
- Mobile navigation drawer has an explicit close button, larger touch targets, safe-area padding, a bounded dynamic viewport height, and retains all role-permitted links and grouped navigation. Language selection remains available inside the mobile drawer.
- Shared `DataTable` now renders readable stacked record cards below the `sm` breakpoint. The first column is the card heading and every remaining column is retained as a labelled detail; the desktop table remains available from `sm` upward.
- Shared mobile styles establish 44px button targets, 46px form controls, and reusable record-card spacing. Input text is 16px on phones to avoid browser auto-zoom when focusing fields.
- Added a mobile workspace-shell regression test for opening/closing navigation, expanding search, and checking document-level horizontal overflow. Existing command-palette tests now exercise the mobile search control on phone-sized viewports.

**Files changed:** `src/components/Layouts.tsx`, `src/components/ui.tsx`, `src/index.css`, and `tests/e2e/authenticated-workflows.spec.ts`.

**Verification:** `npm run build` passed. The focused authenticated-workflow and client-dashboard test files passed 14/14 on the mobile Chromium project and 14/14 on desktop Chromium. `git diff --check` passed. Build output contains only existing third-party Zod/Rollup annotation warnings. No backend, database, API, permission, or business-logic changes were made.

**Still to do:** Test the generic mobile record cards across admin/client list route families with realistic data, validate at 320px and 430px in addition to the tested 360px/Pixel-sized viewports, and continue with Phase 2 task workflows. Phase 1 is the shared foundation, not a claim that every screen is now fully mobile-optimized.

**Audit conclusion:** The current site has a responsive foundation, but the workspace is still too desktop-oriented for comfortable phone use. The fastest meaningful improvement is to redesign shared navigation and record presentation first, then apply mobile-specific hierarchy to individual workflows.

## 10. Phase 2 implementation record — 8 December 2026

**Completed in this batch:**

- Admin project cards now lead with the project title and service icon on phones; the reference, service, status, queue, client, and date fields remain available as labelled details.
- Queue cards now lead with the project title and client name instead of a reference number. Status, assignee, created date, and operational controls remain available in the card.
- Queue status/assignee controls and the internal-note action now use the available card width on phones instead of forcing a fixed 208px minimum width.
- Admin project search and service/status filters stack at full width on phones and return to a compact inline row at larger breakpoints.
- Shared `DataTable` gained optional `mobileTitle` and `mobileTitleKey` props so task-oriented lists can choose a useful card heading without removing any record fields. Existing callers retain the previous behavior unless they opt in.

**Files changed in Phase 2:** `src/components/ui.tsx`, `src/admin/Projects.tsx`, and `src/admin/Queues.tsx`.

**Verification:** `npm run build` and `git diff --check` passed. The expanded Playwright mobile authenticated/client workflow suite passed 15/15. A new test with a mocked admin project record verifies that the card leads with the title, retains reference and service details, hides the desktop table, and does not introduce document-level horizontal overflow at 360px; that test also passed under the desktop project configuration. The broader 15-test desktop run had three transient failures (authentication/navigation timing and a trace-artifact race); all three passed on Playwright retry, and the new admin-card test passed on a separate clean desktop run. Build emitted only the existing Zod/Rollup annotation warnings. No API, permission, backend, database, billing, or business workflow behavior was changed.

### Phase 2 — additional mobile workflow cards — 8 December 2026

**Completed in this batch:**

- Admin invoices and quotations now lead with their public reference and client identity.
- Admin payments lead with the payment reference and linked invoice number; refund actions expand to the available mobile width.
- Client invoice and quotation cards lead with the public reference and amount/status summary. Quotation accept/reject actions are larger, full-width touch targets on phones.
- Deliverable cards lead with the filename, kind and version; Open/Approve actions use the card width.
- Follow-up cards lead with the next action and client; Complete is a full-width mobile action.
- Invoice row actions now stack on narrow screens rather than compressing into a cramped inline row.

**Additional files changed:** `src/admin/Invoices.tsx`, `src/admin/Payments.tsx`, `src/admin/Quotations.tsx`, `src/admin/Deliverables.tsx`, `src/admin/FollowUps.tsx`, `src/client/Invoices.tsx`, and `src/client/Quotations.tsx`.

**Verification and outstanding blocker:** the focused mobile authenticated/client workflow Playwright suite passed 15/15 using a separate test port, and `git diff --check` passed. The production build is currently blocked by a TypeScript declaration-resolution error in the concurrently added `src/public/AuthPages.tsx` import of `src/components/WebThreads.jsx` (`TS7016`, no declaration file found), which is outside this mobile-workflow batch. The existing `WebThreads.jsx.d.ts` is present but TypeScript is not resolving it. I left that unrelated component untouched. Admin invoice/quotation/payment/deliverable/follow-up flows still need route-specific fixture tests and hands-on visual QA at 320px/390px/430px. No API, permission, backend, database, billing, or business workflow behavior was changed.

### Responsive visual and motion refinement — 8 December 2026

**Completed in this batch:**

- Kept the desktop workspace composition intact while tightening phone page-header spacing and making header actions share the available width instead of bunching together.
- Reduced mobile section-card padding and refined section headings so more of each dashboard is visible without making text smaller or removing content.
- Admin and client dashboard metric cards now use a two-column phone grid, then expand to the existing tablet/desktop grid. Metric values use a fluid size and can wrap safely on narrow devices.
- Reduced mobile workspace content gutters and added bottom safe-area spacing for phones with gesture navigation.
- Kept meaningful Motion transitions, shortened decorative page-entry motion on phones, and added a global reduced-motion fallback for users who request less animation. Hover lift is suppressed on touch-only devices.
- No business data, API, permissions, or workflow behavior was changed.

**Files changed:** `src/components/ui.tsx`, `src/components/Layouts.tsx`, `src/admin/Dashboard.tsx`, `src/client/Dashboard.tsx`, and `src/index.css`.

**Verification:** `npm run build` passed (including TypeScript); `git diff --check` passed. A mobile Playwright run was attempted, but the shared test environment was unstable: navigation/auth tests timed out or intermittently failed to locate the workspace navigation button, while 4 tests passed and several passed on retry. The run also reported concurrent trace-artifact cleanup errors. Treat mobile E2E as inconclusive rather than a clean pass; repeat in an isolated browser/test-results run before release. No push or deployment was performed.