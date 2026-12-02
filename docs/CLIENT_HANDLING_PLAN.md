# Client Handling Improvement Plan

## Objective

Make every client interaction accountable from first enquiry through campaign delivery, without creating duplicate records or adding unnecessary infrastructure.

The platform already has client accounts, service requests, staff assignment, quotations, invoices, private files, project messages, notifications, revisions, status history and audit logs. Improvements should connect these existing capabilities into one consistent client relationship workflow.

## Operating principles

- Every client has one canonical account and one contact profile.
- Every piece of work belongs to a client and has a unique request reference.
- Every active request has an owner, a current stage and a next action.
- Client-visible communication is separate from internal notes.
- Files remain private and access is checked against the owning client and request.
- No SMS, publishing, payment or external action runs without explicit authorised approval.
- PostgreSQL schema changes require a reviewed Alembic migration and verified backup.
- Keep the current FastAPI, React/Vite, PostgreSQL and cPanel deployment model.

## Phased delivery

### Phase 1 — Client 360° workspace
- Turn the client list into a useful relationship workspace.
- Show contact and organisation details, account status, service history, active/completed work, recent conversations and invoice balances.
- Link every request and conversation back to its owning client.
- Restrict client-wide financial and relationship information to management roles.
- Do not add a new client table or duplicate request records.

Acceptance: a manager can open one client and understand their current work, communication and outstanding balance without searching several modules. Staff must not gain access to unrelated client records.

### Phase 2 — Enquiry-to-client conversion
- Treat public contact messages as leads, not as disconnected inbox entries.
- Add an explicit review state and an authorised action to convert an enquiry into a client account or attach it to an existing account.
- Prevent duplicate accounts by normalised email and provide a clear duplicate-match path.
- Record who converted the lead and when.
- Do not silently create accounts or send credentials to an unverified address.

Acceptance: every enquiry is either pending review, linked to a client, or closed with a recorded reason.

### Phase 3 — Follow-up and ownership
- Add a small follow-up record linked to a client and optionally a request.
- Capture owner, due date, priority, outcome and completion time.
- Add dashboard queues for due today, overdue, waiting on client and unassigned.
- Make reminders visible in-app first; external email/SMS reminders wait until a delivery provider is configured.
- Keep task creation and completion auditable.

Acceptance: operators can see who must contact which client next, and overdue follow-ups cannot disappear from the work queue.

### Phase 4 — Request service standards
- Define response targets for new enquiries, information requests, client messages and draft reviews.
- Show elapsed time and overdue indicators using the database timestamps.
- Make pause reasons explicit so on-hold work is not mistaken for active work.
- Keep the canonical request status vocabulary and avoid parallel status fields.

Acceptance: managers can identify neglected requests and clients waiting too long.

### Phase 5 — Client communication quality
- Provide a unified conversation view across a client's requests while preserving request context.
- Clearly distinguish internal notes from messages visible to the client.
- Add message templates for acknowledgement, missing information, quotation, progress and delivery.
- Show delivery/read state only where the channel actually supports it.
- Never claim an email or SMS was delivered based only on an in-app notification.

Acceptance: an operator can understand the full communication history and send a context-aware reply without exposing internal notes.

### Phase 6 — Delivery and retention
- Make deliverable versions, approvals and download history easy to review.
- Require final-file checks before marking work complete.
- Show the client what changed and what action is required from them.
- Define retention and deletion policies for personal data, source files and campaign recipient lists.
- Keep downloadable files outside the public web root.

Acceptance: delivery is verifiable, client-specific and traceable; expired or unauthorised links cannot expose files.

### Phase 7 — Operational reliability
- Add structured request IDs to logs and a small set of actionable alerts.
- Verify PostgreSQL migrations, backup/restore and cPanel deployment rollback.
- Add tests for client isolation, role access, duplicate conversion, overdue follow-ups and message visibility.
- Test the client and operator journeys on mobile-sized screens.
- Keep external campaign execution behind explicit approval and reconciliation.

Acceptance: the team can recover from a failed deployment or restore and can prove that one client cannot access another client's data.

## First execution milestone

Start with Phase 1 because it uses existing database records and can improve daily handling without a schema migration. Before adding new follow-up or SLA tables, audit the current request, message, notification and audit flows and define the exact data contract.

## Not in scope for the first release

- A CRM rewrite or separate CRM database.
- Redis/Celery or extra workers solely for client management.
- Automatic bulk SMS, social publishing or advertising spend.
- Unverified email/SMS delivery claims.
- Automatic account creation from public contact messages.
- Production database migrations or deployment without backup verification and an approved rollout.

## Execution log

### Phase 1 — initial slice implemented locally

- Added a management-only client overview endpoint using the existing client, request, message and invoice records.
- Added a client relationship panel to the admin Clients page with active/completed request counts, recent requests, recent conversations and invoice totals.
- Added endpoint tests for the overview response, role restrictions and non-client account handling.
- No database migration or production deployment was performed.
- Frontend production build passed. Backend test execution is currently blocked in this workspace because `email-validator` is missing from the active Python environment; the new Python files pass syntax parsing.

### Phase 2 — enquiry review and conversion implemented locally

- Public contact submissions now have an explicit lifecycle: `new`, `reviewed`, `converted` or `closed`.
- Management can mark an enquiry reviewed, close it with a recorded reason, create a client account, or attach the enquiry to an existing client account with the same email.
- Existing email matches are surfaced before conversion. Existing client accounts must be attached; staff/admin email collisions are rejected. The unique users.email constraint remains the final duplicate guard.
- Conversion and closure are recorded in the existing audit log. The enquiry stores the linked client ID, handler and handling timestamp.
- New client accounts require a manager-supplied temporary password. No email or SMS is sent automatically; the UI warns staff to share credentials securely. Password length is capped to the bcrypt 72-byte limit.
- Added an Alembic migration with a default `new` status so existing contact submissions remain intact.
- Fixed a pre-existing bulk file upload integration that still expected the old upload helper return shape after streaming uploads were introduced. Upload test storage now uses an isolated temporary directory, and bulk/single upload paths clean up files if persistence fails.
- Validation at that milestone: all 109 backend tests passed after the final upload-cleanup changes. The frontend production build, Python compilation, deployment-script syntax and Git whitespace checks pass. Alembic upgrade was tested against SQLite, including preserving a pre-existing contact submission and creating the follow-up table.
- Production PostgreSQL migration and deployment have not been run.

### Phase 3 — follow-up ownership implemented locally

- Added a follow-up record linked to a client and optionally a service request.
- Managers can assign an owner, due date, priority and internal context.
- Staff can see only their assigned follow-ups and can complete them with an outcome; they cannot reassign or edit other follow-up fields.
- Added overdue filtering, completion history and in-app notifications when a follow-up is assigned.
- Added a dedicated Follow-ups page to the admin workspace, including create, filter, complete and request-link actions.
- Added a PostgreSQL-compatible Alembic migration and verified the full migration chain on an isolated SQLite database.
- Added tests for assignment isolation, client/request validation, inactive assignees, completion permissions and overdue filtering.
- Production database and deployment remain untouched.


### Release hardening pass — completed locally

- Corrected the cPanel deployment guide: production uses PostgreSQL, not the SQLite example previously shown. The guide now explains provider prerequisites, PostgreSQL URL configuration, backup verification, migration checks, and release verification.
- Hardened the cPanel release script so it does not pull code automatically and refuses to deploy without explicit opt-in, a recent structurally readable PostgreSQL backup, production environment flags, a clean reviewed main checkout, and the expected cPanel paths.
- Added production startup validation that rejects SQLite URLs, relative/public upload directories, and bcrypt-incompatible administrator passwords.
- Fixed a path-validation defect: resolving a relative upload path before checking it made the absolute-path check ineffective.
- Hardened staff account updates with typed input validation, rejection of unknown fields, prevention of accidental string-to-boolean coercion, self-lockout protection, and super-admin privilege boundaries.
- Added regression tests for production configuration and staff permission boundaries.
- Validation: 119 backend tests pass; frontend production build passes; Python compilation, Alembic head check, shell syntax, release-script refusal check, and git diff --check pass. One non-blocking Starlette/httpx deprecation warning remains.
- No production PostgreSQL connection, migration, file upload, cPanel restart, or deployment was performed.

### API integrity pass — SMS reconciliation and finance concurrency

- Replaced untyped SMS reconciliation recipient dictionaries with strict Pydantic models. Unknown fields, invalid recipient delivery states, oversized provider identifiers/errors, and invalid campaign states are rejected.
- Reconciliation now rejects duplicate recipients and recipients not present in the selected campaign.
- The campaign-level delivery state must agree with the resulting per-recipient states; the server derives the final state and rejects inconsistent operator input.
- Payment recording now locks the invoice row with `SELECT ... FOR UPDATE` before checking and updating its outstanding balance. Refund recording locks the payment and invoice rows before checking the refundable balance and updating the invoice. PostgreSQL uses these row locks to serialize competing writes; SQLite tests do not emulate PostgreSQL lock behavior.
- Added four SMS reconciliation regression tests. Full backend suite: 123 passed. Frontend build, Python compilation, Alembic head check, and `git diff --check` passed. The existing Starlette/httpx deprecation warning remains.
- PostgreSQL concurrency behavior still requires a disposable PostgreSQL staging test; no production database was contacted.

### Authentication secret-handling pass

- Password-reset requests, password-reset submissions, and email-verification submissions now accept strict JSON request bodies instead of query parameters. The frontend uses the updated contract.
- Password reset and email-verification tokens are never sent to these API endpoints in query strings. Regression tests verify the old query-only contract is rejected.
- Issuing a new token for the same user and purpose invalidates any earlier unused token, and token lookups remain hash-based.
- Password inputs are validated against bcrypt's 72-byte UTF-8 limit before hashing, including registration, staff/client account creation, and reset flows.
- Added rate limiting for password-reset and email-verification request issuance endpoints.
- Full backend suite: 126 passed. Frontend build, Python compilation, Alembic head check, and `git diff --check` passed. One non-blocking Starlette/httpx deprecation warning remains.
- Email delivery is still not configured. Production reset/verification messages cannot reach users until a provider is deliberately integrated; no tokens are exposed in production responses.

### Integration credential isolation

- The general administrator settings endpoint now omits keys containing token, secret, password, or API-key markers. Integration credentials remain manageable through their dedicated integration endpoint, which returns configuration status rather than the secret value.
- The generic settings update endpoint rejects attempts to write secret-bearing keys, preventing credentials from being displayed or edited through the ordinary business-settings form.
- Added regression coverage proving the SMS gateway token is not returned by general settings and cannot be changed through that endpoint.
- Full backend suite: 127 passed. Frontend build passed; Python compilation, Alembic head and diff checks remain clean. One non-blocking Starlette/httpx deprecation warning remains.

### Request workflow transition hardening

- Prevented quotes from moving finished, rejected, or cancelled requests back into client review.
- Prevented clients from accepting a `client_review` request when no quote amount exists (for example, when the status was reached through a draft deliverable rather than a quotation).
- Prevented revision requests from reopening terminal requests.
- Prevented resolving the same revision more than once and prevented revision resolution from reopening terminal requests.
- Assignment now rejects inactive staff/admin accounts so new work cannot be routed to disabled users.
- Added regression tests for terminal-state protection, quote acceptance without a quote, repeated revision resolution, and inactive assignees.
- Full backend suite: 131 passed. Python compilation, Alembic head check, and `git diff --check` passed. One non-blocking Starlette/httpx deprecation warning remains.

### Private file access and reporting efficiency pass

- Client file listings now include only their own source uploads and approved deliverables. Internal drafts and unapproved deliverables are not listed and cannot be downloaded or previewed, even when an attachment ID is known.
- Deliverable approval is blocked for terminal requests, repeated approvals, and stale versions when a newer deliverable exists. Only the newest version can be approved.
- Terminal requests reject new source, draft, or deliverable uploads. File listing endpoints use explicit `request_id is not None` filters and cap deliverable history at 500 rows.
- Upload operations now lock the parent request row before version allocation, serializing concurrent uploads to the same request on PostgreSQL. If notification, event publishing, audit logging, or commit fails after the file is moved, the database transaction is rolled back and the stored file is removed.
- Operations reporting now uses grouped database aggregates rather than loading all request rows into Python. Finance reporting uses SQL aggregates for payments, refunds, outstanding balances, and revenue by service; invoice summary rows are capped at 500 and the response includes `invoice_count` and `invoices_truncated` metadata.
- Added tests for private draft visibility, unapproved deliverable access, latest-version approval, duplicate approval, terminal upload/approval rejection, upload cleanup after notification failure, and grouped report results.
- Focused file tests: 9 passed. Focused finance/report tests: 9 passed. Frontend build passed. Full suite to be rerun after this pass.
- Full backend suite after the file and reporting changes: **136 passed**. Frontend production build, Python compilation, Alembic head check, and `git diff --check` passed. One non-blocking Starlette/httpx TestClient deprecation warning remains.

### Query and list performance pass

- Replaced the admin client list's per-client profile lookup with one outer join, removing an N+1 query pattern.
- Moved project search and status filtering into SQL before pagination. Search now covers project ID, title, description, service type, and client name; legacy status aliases match their canonical filter values.
- Added deterministic tie-breaking to project/client pagination and reject negative offsets or zero/oversized page sizes on the audited list endpoints.
- Full backend suite after the preceding file/reporting pass: 136 passed. The new query/list regression tests pass in focused runs; final suite rerun follows.

### Messaging and client history scalability

- Client message history now returns the latest 500 shared messages in chronological display order; internal messages remain excluded. Staff/admin message history eagerly loads sender profiles to avoid per-message relationship queries.
- Client invoice and quotation history, and combined payment/refund history, are bounded to recent records instead of loading unbounded histories. Revision history is capped at 300 records.
- Mark-all-notifications-read now performs a single SQL `UPDATE` instead of loading every unread notification into Python.
- Added explicit regression coverage proving internal project messages never appear in client message history.

### Role-based dashboard and workflow-board isolation

- Staff client-directory results are now restricted to clients with at least one request assigned to that staff member. Managers/admins retain the full client directory.
- The overview API now scopes staff request counts, service counts, recent requests, and client totals to that staff member's assignments. Staff no longer receive SMS campaign totals, financial aggregates, or team-account data in the dashboard response.
- Manager overview responses no longer expose payment or outstanding-invoice totals; only admin and super-admin receive those finance aggregates. The dashboard UI hides finance cards and finance navigation for roles without finance permission, and hides SMS/team panels and unavailable actions from staff.
- The cross-queue workflow board now joins client and assignee names in one query, applies search/status/queue/service filters before pagination, supports legacy status aliases, and validates pagination bounds.
- Added regression tests for staff directory scope, staff dashboard scope, manager financial visibility, workflow search/legacy status filtering, and invalid pagination.
- Full backend suite after the role and workflow-board changes: **144 passed**. Frontend TypeScript/production build, Python compilation, Alembic head, cPanel release-script syntax, and `git diff --check` all passed. One non-blocking Starlette/httpx TestClient deprecation warning remains.

### Frontend route and role alignment

- Added route-level role gates for staff management, contact inbox, billing management, finance, audit logs, settings, integrations, permissions, and content-management pages. Unauthorized operators are redirected to the dashboard under the same admin URL base, including the obscured entry path.
- Staff navigation no longer exposes content-management pages. The client directory now hides account creation and the management-only client 360 overview for staff; staff see only assigned clients and cannot trigger management-only actions.
- Confirmed follow-up UI is role-aware: staff can only complete assigned items, while managers/admins can create, assign and manage the queue.
- Super-admin operational actions now include project completion, planning, notes, and assignment eligibility, matching the existing super-admin inheritance policy. Added a regression test for super-admin planning and completion.
- Reworked the legacy per-queue API to join client names, filter search in SQL before pagination, cap results at 500, and reject negative offsets. Client request history is capped at 500 recent requests.
- Added regression coverage for queue search-before-pagination and pagination validation.
- Final regression run for this pass: **146 backend tests passed**; frontend TypeScript/production build passed; Python compilation, Alembic head, guarded deployment script syntax, and `git diff --check` passed. The only test warning is the existing non-blocking Starlette/httpx deprecation.

### Remaining list-query and bulk-operation cleanup

- Client project history now uses canonical legacy-status filtering and is capped at 500 recent requests.
- Client status history now joins actor names in one query instead of fetching one user per audit row.
- Client 360 conversation history now joins sender names in one query; staff directory now joins profiles and caps the result at 200, eliminating another N+1 pattern.
- Public/admin portfolio lists and admin announcement lists are capped at 500 records. The SMS queue is capped at the latest 200 campaigns and eagerly loads related requests.
- SMS submission success/failure now updates recipient states with bulk SQL `UPDATE` statements rather than loading every recipient into Python.
- Focused regression checks passed: 21 client/admin tests and 14 SMS tests; Python compilation and Alembic head check passed.
- Full suite after this cleanup: **146 passed**. The first run exposed a renamed status-history actor variable; it was corrected and the complete suite passed on rerun. Frontend production build, Python compilation, Alembic head and `git diff --check` are clean.

### Token concurrency and inactive-account handling

- Password-reset issuance now locks the owning user row before invalidating prior unused tokens and creating the next token. This serializes concurrent reissues on PostgreSQL even when no active token rows exist.
- Password-reset and email-verification consumption now lock the selected token row before checking/marking it used, preventing concurrent reuse on PostgreSQL.
- Deactivated accounts receive the same generic password-reset response as unknown accounts and cannot consume a reset token.
- Added regression coverage for deactivated-account reset requests. Focused auth suite: 8 passed. PostgreSQL lock behavior still requires staging verification.
- Added the missing route-level guard to the SMS queue page so staff cannot open a manager/admin-only page directly. Frontend TypeScript and production build passed after the route update.
- Latest full backend regression run: **147 passed**. Frontend production build, Python compilation, Alembic head, deployment script syntax and diff checks pass.

### Local browser smoke test

- Served the built frontend with Vite preview and exercised the public homepage, sign-in, registration, password reset, email verification, services, portfolio, contact, privacy and terms routes in headless Chromium.
- Confirmed the expected page headings render and no browser runtime exceptions or failed module-load errors were reported.
- Verified unauthenticated requests to `/admin/staff`, `/admin/payments`, the obscured admin route, and `/client/dashboard` redirect to the sign-in screen.
- This was a static frontend smoke test without a running API/database. Authenticated admin/manager/staff/client walkthroughs and live API workflows remain pending.

### File upload and revision queue hardening

- Bulk source-photo uploads now use the same request-row lock and terminal-state guard as single-file uploads. This closes a path where a finished request could still receive files through the bulk endpoint.
- Bulk uploads now enforce a combined batch-size limit in addition to the existing per-file limit, and retain all-or-nothing cleanup if any file fails validation or the aggregate limit is exceeded.
- Deliverable approval now locks the parent request and attachment, using the same request-first lock order as uploads. On PostgreSQL this serializes approval against a concurrent newer-version upload, preventing an older version from being approved while a newer one is being added.
- The revision queue now applies staff assignment scope in SQL before pagination and uses a joined query rather than per-row request/user lookups. Added bounded skip/limit pagination while preserving the existing default array response.
- SMS validation now uses a strict request schema, rejecting missing fields and unexpected properties. Campaign import, cleaning, pause, cancellation and reconciliation now lock the campaign row before checking and mutating state, reducing races between simultaneous management requests.
- Regression coverage added for bulk upload terminal-state bypass, aggregate batch size and cleanup, staff revision filtering before pagination, and strict SMS validation.
- Full backend suite: 152 passed. Frontend production build, Python compilation, Alembic head check and git diff check passed. One non-blocking Starlette/httpx deprecation warning remains.
- PostgreSQL row-lock behavior is not simulated by the SQLite test harness; the concurrency guarantees still need validation against a disposable PostgreSQL staging database.

### Authenticated browser walkthrough with disposable data

- Created a temporary SQLite database outside the repository and seeded disposable admin, manager, staff, and client accounts plus assigned/unassigned sample requests. No production database or real customer data was used.
- Ran the built frontend and FastAPI API behind a same-origin local proxy, then exercised authenticated dashboard and role-specific routes in headless Chromium.
- Admin and manager dashboards displayed both sample requests; staff dashboard displayed only the assigned request; client dashboard displayed only that client's request.
- Staff client directory showed the assigned client and excluded the unrelated client. Direct staff navigation to staff administration and payments redirected to the dashboard. Manager reports rendered. Finance cards were visible only to admin; SMS campaign panels were hidden from staff.
- No browser runtime exceptions or API 500 errors were found during these smoke walkthroughs.
- This validates the role/navigation and basic page/API integration on disposable SQLite only. PostgreSQL locking, full workflow form interactions, real uploads, and cPanel behavior still require staging verification.

### SMS campaign transition race hardening

- Approval and execution now lock the campaign row before checking/updating state. This serializes them with recipient import, cleaning, pause, cancel and reconciliation.
- Pause is now permitted only before provider submission begins. Once a campaign is submitting or submitted, the API rejects pause rather than implying that provider-accepted messages can be stopped.
- Cancellation is limited to unsent/pre-submission states (including a paused campaign). Unknown, submitted, partially delivered and delivery-failed campaigns cannot be relabelled as simply cancelled.
- Recipient import on a paused campaign is rejected if any recipient is already submitted, delivered, failed or otherwise uncertain; it remains available only when the paused campaign is genuinely unsent.
- Added regression tests for submitted/unknown cancellation and pause rejection, safe pre-submission pause/cancel, and paused campaigns with submitted recipients. Focused SMS state tests: 12 passed; import/bulk-upload tests: 7 passed.
- Recipient imports now preserve the original recipient order and append new numbers in the uploaded file's order; the import regression asserts the exact ordered list.
- SMS execution now rolls back a failed post-provider transaction, reloads and locks the campaign, and persists an `unknown` state in a fresh transaction. Optional uncertainty notifications run inside a savepoint so a notification failure cannot erase the critical unknown state or permit a blind retry. Added a regression test simulating notification failure after provider acceptance.
- Updated the static safety assertion to validate the stronger rollback/row-lock unknown-state implementation rather than depending on the old compact assignment formatting.
- Final verification after the SMS campaign race and recovery changes: **157 backend tests passed**. Frontend production build, Python compilation, Alembic head, cPanel release-script syntax, and `git diff --check` passed. The existing Starlette/httpx deprecation warning remains non-blocking.

### Browser accessibility and repeatable local E2E

- Named SectionCard panels now expose their visible string title as an accessible region label. This gives assistive technology and browser automation stable landmarks without adding redundant labels to the UI.
- Updated the browser checks to target the current visible form labels and notification list semantics.
- Added scripts/run_e2e_local.sh and documented it in e2e/README.md. It provisions a disposable SQLite database and private upload directory, seeds a temporary admin, starts isolated FastAPI/Vite processes, runs Chromium tests, then stops the processes and deletes the temporary environment on success. It does not touch the normal app database, production settings, or Docker services.
- Full browser E2E suite: 6 passed. Covered hidden-admin entry and redirects, public/client/admin page crawling, client request submission and live status tracking, workflow/project search, and SMS estimate UI. No browser/API errors were reported by the passing suite.
- Frontend production build passed (main entry 366.10 KB / 112.28 KB gzip; Reports remains separately lazy-loaded at 399.72 KB / 109.89 KB gzip). Backend suite remains 152 passed; Python compilation, Alembic head, shell syntax, git diff and VS Code diagnostics passed.
- The isolated E2E environment used SQLite only for browser coverage. PostgreSQL-specific locks and production cPanel behavior remain to be tested separately.

### Full local Playwright E2E run

- Ran `scripts/run_e2e_local.sh` successfully with unused ports 18765/18766. It created a disposable SQLite database, seeded a temporary administrator, started FastAPI and Vite, ran Chromium/Playwright tests, then stopped both servers and removed the temporary environment.
- All **6 browser E2E tests passed**. Coverage includes hidden-admin routing, workflow board, operator redirects, client SMS submission confirmation, and public/client/admin pages for browser/API errors.
- Fixed the local E2E runner's cleanup/Chromium conditional so it exits cleanly after the test suite and still cleans only its own temporary directory.
- This does not validate PostgreSQL-specific locking, cPanel/Passenger, or live provider delivery.

### Client 360 activity history

- Added a unified activity timeline to the existing management-only client overview, reusing existing tables without a new migration.
- Timeline includes request creation, status changes, client/staff messages, internal notes, file uploads, deliverable approvals, invoice issuance, payment recording, follow-up creation/completion, revisions and converted enquiries.
- Every source query is client-scoped, bounded, and uses SQL joins for actor names; the combined result is sorted and capped to the latest 40 events. The UI displays the latest 12 with timestamps, request references, actor names and internal-note labels.
- Added API regression coverage across request, message, file upload, approval, status change and follow-up events.
- Added Playwright coverage that opens Client 360 and verifies the activity timeline shows request, conversation, deliverable, approval, status and follow-up events. The local E2E suite remains **7 passed**.
- Hardened E2E cleanup to remove follow-ups, realtime events, converted enquiries and request-linked audit rows before deleting temporary users/requests in shared test databases.

### PostgreSQL integration and backup/restore verification

- The test harness now supports TEST_DATABASE_URL, allowing the same backend suite to run against PostgreSQL while retaining isolated SQLite as the default. SQLite-specific connection options are only applied for SQLite.
- Created a disposable PostgreSQL 16 container and fresh databases, applied every Alembic migration through d4e5f6a7b8c9, and ran the complete backend suite: 163 passed, including the concurrent payment/refund integration tests.
- Re-ran the ordinary SQLite suite: 161 passed, 2 PostgreSQL-only concurrency tests skipped as intended.
- Created a custom-format pg_dump backup from the disposable database, restored it into a separate database with pg_restore, verified the restored Alembic revision and checked representative row counts for users, requests, invoices and follow-ups. The restore matched the source database.
- Removed the disposable PostgreSQL container and temporary driver install after verification. The pre-existing Documind PostgreSQL container was left running and untouched.
- Hardened SMS gateway configuration: strict request schema, bounded values, valid hostname/IP/URL validation, port range checks, control-character rejection in tokens, and one atomic settings-plus-audit transaction. Client recipient results now omit provider IDs and raw provider diagnostic errors.
- SMS safety suite: 16 passed on SQLite; SMS and finance concurrency suite: 27 passed on PostgreSQL. The full PostgreSQL suite result above includes these changes.
- Remaining production-only checks: actual cPanel database provider connectivity/SSL, Passenger environment behavior, private filesystem permissions and the provider-specific release/rollback rehearsal. No production credentials, database or hosting environment were accessed.
- Latest verification after Client 360 timeline integration: **158 backend tests passed, 2 skipped**; **7 Playwright browser E2E tests passed**; frontend production build, Python compilation, Alembic head, both shell-script syntax checks and `git diff --check` passed. One existing Starlette/httpx deprecation warning remains non-blocking.

### API contract and report-window validation

- Internal project notes now require a strict JSON body (`InternalNoteIn`) rather than query-string content. Blank notes, overlong notes, and unknown properties are rejected; frontend note mutations now send JSON. Existing staff assignment checks and client-side privacy remain unchanged.
- Dashboard, operations, and finance report windows now reject unsupported periods, date parameters on non-custom periods, incomplete custom ranges, malformed ISO-8601 values, reversed ranges, and custom ranges longer than five years. Offset-aware values are normalized to naive UTC for the existing database convention.
- Added regression tests for the internal-note request contract and invalid/custom report windows. Fixed a workflow filter test to constrain its search term so unrelated earlier requests do not make it flaky.
- Current focused regression group: 22 passed, 2 skipped. The full suite and browser suite are being rerun after these changes.

### Phase 1 — API contracts and security (continued)

- Internal request notes now use a dedicated JSON schema: unknown fields are rejected, blank notes are rejected, and note length is capped at 5,000 characters. Admin queue/project screens now submit the body as JSON rather than query parameters.
- General client request submissions reject unknown fields, trim and validate required text, cap service/deadline field lengths, and bound nested `request_data` to 20 KB. The mutable dictionary default was replaced with a factory.
- SMS campaign request bodies now reject unknown fields, require a nonblank title/message, and cap title, description and scheduling strings.
- Private attachment downloads now validate stored filenames and resolved paths remain directly inside the private upload directory; absolute paths, traversal values and symlink targets are refused.
- Regression coverage added for invalid note bodies, request payload size/unknown fields, and corrupted attachment storage paths.
- Workflow board tests now filter on unique request references where they assert a single result, avoiding false failures when other tests create requests in the same isolated test database.

### Quotation lifecycle and concurrency hardening

- Itemized quotation creation now locks its parent request, refuses terminal requests, and prevents a second pending quotation from being issued.
- Client acceptance/rejection locks the parent request before the quotation row, rechecks ownership/state after acquiring locks, and cannot reopen a finished/rejected/cancelled request. Acceptance also rejects expired or malformed legacy validity dates.
- Quotation validity input is now an ISO `YYYY-MM-DD` date and cannot be set in the past.
- The legacy single-amount quote endpoint and itemized quotation endpoint now refuse to create overlapping pending offers. Request status changes, assignment, planning, and legacy quote/accept actions use request row locks. Assignment/planning reject terminal requests. Super-admin now has the same operational status, assignment, planning and quote permissions as other managers/admins.
- Added regression coverage for duplicate pending quotations, terminal request decisions, expired/malformed validity dates, and conflicts between the legacy and itemized quotation flows.

### Phase 2 — Core business workflows (finance integrity pass)

- Invoice creation from an itemized quotation now requires that quotation to have been accepted by its client. Rejected, pending or unrelated quotations cannot be invoiced.
- Invoice creation locks the owning request and quotation before checking eligibility. A second invoice cannot be issued against the same quotation, including concurrent submissions using the same request lock.
- Invoice and quotation line items now reject blank descriptions and unknown fields, and the number of lines is capped at 100.
- Invoice dates must use ISO `YYYY-MM-DD` values. Quotation expiry strings are length-bounded and remain ISO-date validated.
- Financial calculations now reject discounts greater than subtotal and totals beyond the supported signed database integer range, preventing silent negative-subtotal clamping and integer overflow.
- Payment and refund payloads reject unknown fields and cap amounts to the supported range. Existing invoice row locks continue to serialize payment/refund balance updates.
- The end-to-end finance happy path now explicitly accepts the quotation before invoicing it. New regression tests cover premature/duplicate invoicing, excessive discounts, invalid dates and excessive totals.
- Finance regression tests: 20 passed, 2 PostgreSQL-only concurrency tests skipped on SQLite.

### Phase 2 — Core business workflows (verification)

- Full backend suite after the finance changes: 176 passed, 2 skipped (the two PostgreSQL-only concurrency tests are skipped when running on SQLite).
- Finance API regression subset: 20 passed, 2 PostgreSQL-only tests skipped.
- No new database migration was required for this invoice/quotation integrity pass.

### Phase 3 — Frontend workflow and accessibility pass (in progress)

- Admin invoice creation now offers a dropdown of accepted quotations rather than requiring staff to know an internal numeric quotation ID. Selecting one copies the request, line items, discount and tax into the invoice form. Manual invoices remain available.
- Invoice and quotation forms now mirror backend amount limits, line-count limits, required trimmed descriptions, and discount-versus-subtotal validation. Invoice dates are checked for ISO date format before submission.
- Payment entry now keeps the dialog and entered values available after an API error instead of closing and discarding the operator's input.
- The shared confirmation dialog now moves focus into the dialog, traps keyboard tab navigation, restores focus on close, locks background scrolling, supports Escape, and prevents backdrop/close-button dismissal while a mutation is busy.
- Corrected quotation help text to say an accepted quotation moves the request to `working`, matching backend behavior.
- Added a Chromium end-to-end workflow covering accepted quotation selection, automatic invoice line-item population, invoice issuance, payment recording, Escape handling and focus restoration.
- E2E runner now supports `E2E_TEST_PATH` for focused browser tests and terminates child server processes during cleanup so failed runs do not leave orphaned local servers.
- Latest full Chromium suite: 10 passed. Focused finance-dialog test: 1 passed. Frontend production build passed.

### Quotation, follow-up and invoice browser workflows

- Added Playwright coverage for a client accepting and rejecting itemized quotations in the portal, including confirmation dialogs and persisted status checks.
- Added Playwright coverage for an administrator completing a client follow-up in the UI and verifying the recorded outcome.
- Existing invoice browser flow now runs with the expanded suite; corrected its currency assertion to match the UI's grouped thousands formatting (`NPR 2,500`).
- Complete Chromium E2E suite: **10 passed**. The suite covers public/client/admin pages, hidden admin entry, queue/project search, client request submission and live status, Client 360 activity, SMS estimate/submission, quotation decisions, follow-up completion, and accepted-quotation invoice/payment UI.
- Revalidated backend after quotation locking changes: **178 passed on disposable PostgreSQL 16** with every Alembic migration applied to d4e5f6a7b8c9; **174 passed and 2 PostgreSQL-only tests skipped on SQLite**. The disposable PostgreSQL container was removed; the existing Documind database container was not changed.

### Phase 3 — Frontend workflow and accessibility pass (continued)

- Admin quotation and invoice lists now display client names rather than only numeric client IDs. Backend list queries join the client name and eager-load item rows to avoid one query per invoice/quotation.
- The unused legacy `src/style.css` file was removed; the app entry point imports only the active design system stylesheet.
- Public and workspace mobile navigation now exposes `aria-expanded`/`aria-controls`, closes on Escape and route changes, and the workspace drawer locks background scrolling while open.
- Added a responsive Chromium test covering public and admin mobile menus, Escape dismissal, route navigation and clean browser/API behavior.
- Focused mobile-navigation E2E test: 1 passed. Focused invoice/payment dialog E2E test: 1 passed. Latest full E2E suite before the mobile test: 10 passed; rerun the full suite after this change.

### Private file delivery browser regression and URL fix

- Added a full browser workflow that uploads an internal draft and a deliverable from the admin project page, approves the deliverable, verifies the client cannot see the draft, and downloads the approved file from the client project page while checking the exact downloaded bytes.
- The new test exposed a real cross-origin bug: signed file URLs returned by the API begin with `/api/v1/...`, but the frontend was resolving them relative to the frontend origin. `signedUrl()` now resolves server-issued paths against the configured API origin, fixing both downloads and inline previews when frontend and API use separate origins.
- Full Chromium E2E suite: **12 passed**, including the private draft/approved deliverable/download scenario.

### Phase 3 — Frontend workflow and accessibility (verification)

- Full frontend production build passes with TypeScript checking.
- Full Chromium suite after finance, dialog, client-name and mobile-navigation changes: 12 passed.
- Full backend suite after Phase 3 UI/API list changes: 176 passed, 2 skipped on SQLite (PostgreSQL-only concurrency cases).
- Python compilation, Alembic head and shell syntax checks pass. The existing Starlette/httpx TestClient deprecation warning remains non-blocking.

### Phase 4 — Reporting and performance (in progress)

- Fixed a report correctness issue: invoice revenue by service now respects the selected reporting window instead of aggregating all historical invoices regardless of the selected period.
- Added a regression test that backdates one invoice and proves 30-day and 90-day service revenue differ correctly.
- Added five date indexes for service requests, quotations, invoices, payments and refunds to support report window filters and newest-first finance lists.
- Added Alembic migration `e5f6a7b8c9d0_add_reporting_date_indexes.py`, following `d4e5f6a7b8c9`.
- Validated a fresh SQLite migration from the initial schema through `e5f6a7b8c9d0` and confirmed all five indexes exist. PostgreSQL migration rehearsal is still required before production rollout.

### Phase 4 — PostgreSQL validation and report semantics

- The new `e5f6a7b8c9d0` migration was applied successfully to a disposable PostgreSQL 16 database. All five reporting indexes were verified in PostgreSQL's catalog.
- The full backend suite passed against disposable PostgreSQL 16: 179 passed, 0 skipped. This included the real PostgreSQL payment/refund concurrency tests.
- A custom-format `pg_dump` backup restored into a separate disposable database. The restored database reported revision `e5f6a7b8c9d0` and all five reporting indexes.
- Additional period-revenue and zero-value-category tests passed against PostgreSQL after the report query was corrected.
- The finance report now omits service categories with no invoice revenue in the selected period, so the UI's empty state is meaningful. The UI explains that outstanding is a current all-invoice balance while revenue-by-service is period-scoped.
- All PostgreSQL validation used a temporary local PostgreSQL 16 container and disposable databases only; no production database was contacted or modified.
- Extended the file-delivery E2E case to upload two versions of the same filename, prove that approval of the stale version is rejected, approve only the latest version, and confirm the client sees/downloads only that approved version. The expected stale-version 409 is asserted explicitly; the remaining browser/API error collector stays clean.
- The repeated-upload flow also exposed that the admin and client project file inputs retained their old browser value after a successful upload. Both file inputs now remount/reset after success so users can upload the same filename again without manually clearing the chooser.
- Re-run after these additions: **12 Chromium E2E tests passed**.

### Final verification against the current migration head

- Current Alembic head is `e5f6a7b8c9d0_add_reporting_date_indexes.py` (five created-at indexes for service requests, quotations, invoices, payments and refunds).
- Fresh disposable PostgreSQL 16 database migrated from the initial schema through `e5f6a7b8c9d0`; the complete backend suite passed **180 tests, 0 skipped**. This includes PostgreSQL row-lock/concurrency tests.
- Complete SQLite backend suite passed **178 tests, 2 skipped** (the two tests require PostgreSQL row locking).
- Complete Chromium E2E suite passed **12 tests**, including stale deliverable version rejection and latest-version-only client download.
- Latest frontend production build passed: 2122 modules transformed; main bundle 367.79 KB (112.76 KB gzip), Reports chunk 399.92 KB (109.97 KB gzip). Python AST parsing, Alembic head, shell syntax and `git diff --check` passed. VS Code diagnostics are empty.
- The disposable `campaign-pg-report-test` PostgreSQL 16 container remains available locally on `127.0.0.1:55432` for further staging-style checks. The Documind containers were not changed. No production systems were contacted.


### Phase 5 — Responsive UI consistency and status clarity

- Expanded the shared status palette for the states used across enquiries, email verification, SMS delivery, publishing, integration health and account lifecycle. New states now use consistent success, attention, neutral and failure treatments rather than falling back to an unrelated default.
- Responsive table columns are now applied consistently across projects, queues, invoices, quotations, payments, SMS campaigns, audit logs, deliverables, staff, client projects and payment history. Essential identifiers and primary actions remain visible; secondary metadata is progressively hidden at smaller breakpoints.
- Shared tables now reduce their minimum width on mobile and display a short hint whenever secondary columns are hidden.
- Added a Playwright regression that creates a real test request, verifies the project table's essential columns remain visible at 390px, confirms secondary columns return at desktop width, and ensures the page itself does not overflow horizontally.
- Focused responsive table test: **1 passed**. Full Chromium suite: **14 passed**. Frontend TypeScript production build passed (2122 modules transformed).
- Python compilation, Alembic head check and `git diff --check` remain clean. No backend behavior or production deployment was changed in this UI-only phase.

### Remaining phases

1. **Phase 6 — Final role and workflow coverage:** expand browser checks for manager/staff/client route access, refunds, file approval/version replacement, and empty/error/loading states across all main modules.
2. **Phase 7b — Provider activation:** approve a verified sender and SMTP host/credentials, test delivery to controlled inboxes, then decide whether delivery logs and durable retries are required for expected volume. SMTP is currently disabled; no real email has been sent.
3. **Phase 8 — Business-hour SLA:** obtain business operating hours, holidays and response targets first; then implement configurable due-time calculations and visible overdue/escalation indicators.
4. **Phase 9 — cPanel release rehearsal:** confirm the actual host's PostgreSQL support, SSL/connection requirements, Passenger mount path, environment-variable loading and private upload permissions; rehearse backup, migration, static publish, restart and rollback on staging.
5. **Production release:** separate approval after the staging rehearsal and verified production backup. No live migration or deployment is authorized by this plan.

### Phase 6 — Role boundaries and financial browser workflows

- Added a browser role-boundary scenario that provisions temporary manager and staff accounts, creates two client requests, assigns only one to the staff member, and verifies staff can see only the assigned request/client while managers can see both. Staff and managers receive 403 for finance-only payment APIs; clients cannot access admin project APIs; admins retain finance access.
- Browser navigation checks confirm managers can open invoices but are redirected away from finance-only payments, staff can open their project workspace but not payments, and clients attempting to open the admin workspace are redirected to the client dashboard.
- Expanded the finance browser workflow through the refund screen. An over-limit refund is rejected, the dialog stays open with the entered reason, and a valid partial refund updates the invoice balance/status and appears as a negative refund row in the client payment history.
- Refund dialogs now remain open after API errors, retain operator-entered values for correction, and prevent dismissal while the refund request is pending.
- The full run exposed duplicate mobile table hints where page-level instructions overlapped the shared DataTable hint. Removed the redundant hints from DataTable pages; the shared component is now the single source of guidance.
- Role-boundary test: **1 passed**. Refund-extended invoice workflow: **1 passed**. Responsive table test: **1 passed**. Full Chromium suite: **16 passed**.
- Frontend production build passed after the refund dialog changes. Python compilation, Alembic head, shell syntax and `git diff --check` passed. No production data or services were touched.


### Phase 7 — Transactional email foundation (provider-neutral)

- Added a standard-library SMTP adapter supporting STARTTLS or implicit TLS, optional authenticated relay, certificate validation, an 8-second default timeout (bounded 2–30 seconds), and plain-text plus HTML messages. No third-party email SDK or extra worker is required.
- Added server-only settings: `PUBLIC_APP_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_STARTTLS`, `SMTP_SSL` and `SMTP_TIMEOUT`. Production validation requires an HTTPS app origin, a sender identity, paired credentials and an encrypted SMTP transport whenever an SMTP host is enabled.
- Added one-time password-reset and email-verification links using the existing hashed, expiring, single-use token table. Tokens are never returned to production clients. Password-reset responses remain identical for known/unknown addresses; if delivery fails, the token is invalidated. Verification returns an explicit unavailable/send-failed response because the user is already authenticated.
- Added an admin-only email integration status endpoint and a read-only status card in Integrations. It reports configuration booleans only; SMTP host, sender address, username and password are not returned.
- Updated the reset/verification UI copy to explain email delivery and support opening a reset link directly with its token query parameter.
- Added `.env.example` placeholders and cPanel deployment documentation. No real credentials were entered and no email was sent.
- Targeted email/auth/config/integration tests after the final HTTPS-origin path checks: **29 passed**; full disposable PostgreSQL suite after all email changes: **191 passed**. SQLite suite: **189 passed, 2 PostgreSQL-only tests skipped**. Full Chromium suite: **16 passed**. Frontend production build passed (2122 modules).
- SMTP delivery remains disabled until the user supplies/approves a verified sender and hosting SMTP settings. This implementation sends synchronously with a short timeout; durable retry/outbox behavior is intentionally deferred until a provider and operational retry policy are selected.

### Phase 9 — cPanel release rehearsal (local/static checks)

- Confirmed `a2wsgi==1.10.10` is pinned in backend requirements.
- Exercised the actual `backend/passenger_wsgi.py` adapter in a local WSGI harness with Passenger-style `SCRIPT_NAME=/api` and `PATH_INFO=/health`; it returned `200 OK` with the FastAPI health payload. This validates the adapter's prefix restoration locally, not the cPanel host itself.
- Hardened `scripts/deploy-cpanel.sh` to require `APP_ROOT_PATH=/api`, verify that the existing cPanel app root contains `passenger_wsgi.py`, `alembic.ini` and `requirements.txt`, stage those files alongside `app/` and `migrations/`, back them up, restore them on source rollback, and import the new app in the cPanel virtualenv before running Alembic.
- The release script still does not pull, install dependencies, restart Passenger, or reverse database migrations. If requirements change, the reviewed requirements must be installed into the cPanel virtualenv before release. The script requires a verified recent PostgreSQL backup and a clean reviewed `main` checkout.
- Tested the script's default refusal path: it exits before touching the application or database when the explicit production approval flag is absent. Shell syntax and `git diff --check` pass.
- No cPanel host, production database, live filesystem, DNS, or Passenger process was contacted. Provider-specific SSL, app paths, environment loading and upload permissions remain release gates.

### Phase 7 — Account email UX and release-path polish

- Reset and verification email links now open their forms with the token prefilled from the URL. A browser regression covers both routes.
- Frontend registration/reset password validation now mirrors the backend bcrypt limit: 12–128 characters and no more than 72 UTF-8 bytes. The browser test verifies a 75-byte Nepali password is blocked before an API request.
- Password-reset and verification request dialogs now remain visible while the request is pending, disable dismissal during submission, and close only after success/failure feedback. The reset confirmation text explains that a secure email link is sent only when delivery is configured.
- Focused account-link/password validation browser test: **1 passed**. Full Chromium suite after these UI changes: **16 passed**. Frontend build and Python/shell/diff checks pass.

### Phase 4 — Reporting date-boundary correctness (continued)

- Standardized report SQL filters on half-open windows (`created_at >= start` and `created_at < end`) so an event exactly at midnight is not counted in both adjacent reporting days.
- Custom date-only end values still include the full calendar day; custom ISO timestamps are now exact end bounds and no longer silently include an extra 24 hours.
- Added regression coverage for an invoice exactly at the next midnight and for timestamp end-bound parsing. Both targeted tests passed against PostgreSQL 16.

### Phase 4 — Reporting query and date-boundary verification

- Invoice revenue-by-service now uses an inner join driven by invoice date filters, avoiding a full outer aggregation over every service request just to produce zero-value categories.
- Reporting windows use half-open SQL ranges. Date-only custom end dates include that day; timestamp end dates are exact instants. The midnight boundary regression passes.
- Fresh-database full PostgreSQL 16 backend suite: 194 passed, 0 skipped. Fresh-database full SQLite suite: 192 passed, 2 PostgreSQL-only concurrency tests skipped.
- The earlier PostgreSQL failure on the reused test database was due to stale test fixtures (fixed category names, slugs, email addresses and a deliberately corrupted storage path). Full runs now use a new disposable database; the storage-path test uses a unique corruption value so it is repeatable on a reused test database.

### Phase 5 — Private file delivery and ownership checks

- Client deliverables listing now requires both `kind='deliverable'` and `is_final=true`; inconsistent source/draft metadata cannot appear as an approved deliverable.
- File readability returns 404 if an attachment's parent request is missing, rather than raising an attribute error.
- Added staff authorization coverage: an assigned staff member can list and download a request's private files; another staff member cannot list or obtain a signed URL for them.
- Focused file/preview regression: 15 passed on SQLite. File, preview and finance regression: 39 passed on a fresh PostgreSQL database.
- Full Chromium suite: 16 passed. One earlier run hit a transient Vite/Tailwind dev-server transform failure; a clean focused page crawl and the subsequent complete browser suite both passed.
- Frontend production build passes. Main JS bundle is about 370 KB (113 KB gzip); the reports route remains separately lazy-loaded at about 400 KB (110 KB gzip).

### Phase 6 — cPanel release safety rehearsal (static/preflight only)

- Reviewed the release script against the runbook and current Passenger adapter. The script requires `APP_ROOT_PATH=/api`, PostgreSQL, production environment flags, a fresh readable backup, existing cPanel paths, a Passenger entry point, Alembic metadata, a clean `main` checkout and a built frontend.
- Verified the production-deploy guard fails closed when `ALLOW_PRODUCTION_DEPLOY` is absent. The command exited before touching any deployment paths.
- Confirmed the script stages and backs up backend source/Passenger metadata, publishes hashed assets before atomically replacing `index.html`, and deliberately does not restart Passenger or attempt an automatic PostgreSQL downgrade.
- Confirmed local workspace diagnostics are empty, shell syntax checks pass, Python compilation passes, and Alembic has one head (`e5f6a7b8c9d0`).
- Actual cPanel release rehearsal remains blocked until the hosting provider supplies/validates PostgreSQL access, Passenger paths/environment, private upload permissions and a staging backup. No production or cPanel environment was accessed.

### Phase 7 — Operational health and readiness

- Kept `/api/health` as a fast liveness check and added `/api/ready` as a database readiness check (`SELECT 1`). The readiness endpoint returns HTTP 503 with a generic response when PostgreSQL is unavailable; it does not expose connection strings or driver errors.
- PostgreSQL connection attempts now have a five-second connect timeout so an unavailable database cannot leave the single Passenger worker waiting on a long default connection timeout.
- Updated the cPanel post-release runbook to check both liveness and database readiness.
- Readiness tests pass on both SQLite and PostgreSQL (2 tests each). Full backend regression after these changes: PostgreSQL 16 — 196 passed, 0 skipped; SQLite — 194 passed, 2 PostgreSQL-only concurrency tests skipped.

### Phase 8 — Reports route performance

- Split Recharts into a separately lazy-loaded `ReportsCharts` component. The Reports route entry chunk dropped from 399.92 KB (109.97 KB gzip) to 2.55 KB (1.05 KB gzip); chart code is now its own 397.11 KB chunk (109.41 KB gzip) and loads only when report data is ready.
- Full Chromium suite after the chart split: 16 passed. Frontend production build and TypeScript checks pass.
