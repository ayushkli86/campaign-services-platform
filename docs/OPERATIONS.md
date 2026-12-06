# Backend operations runbook

This runbook describes operational checks for the FastAPI application. It does not imply that production hosting has been deployed or verified.

## Before a release

- Confirm the intended Git revision and inspect all modified/untracked files.
- Confirm the target environment and database identity.
- Review the Alembic migration files and current database revision.
- Create a PostgreSQL backup and verify it is readable; test restore separately.
- Build the frontend from the reviewed source.
- Confirm environment variables and private upload directory permissions.
- Keep external sending integrations disabled until credentials and provider behavior are verified.

For cPanel, use the guarded procedure in [DEPLOY_CPANEL.md](../DEPLOY_CPANEL.md). Do not bypass its backup, revision, and confirmation checks.

## Health checks

- `/api/health` is a liveness check.
- `/api/ready` checks database readiness and should return an unavailable response if PostgreSQL cannot be reached.
- `/docs` is FastAPI's interactive API documentation; restrict exposure if required by the deployment's security policy.

A successful health response does not prove that email, SMS, push, file storage, or every workflow is working.

## Database and migrations

From the backend environment:

```bash
python -m alembic current
python -m alembic heads
python -m alembic upgrade head
python -m alembic current
```

Run `upgrade head` only after reviewing the migration and confirming a verified backup. Never use application startup table creation as a production migration strategy. Alembic autogeneration output must be reviewed before use.

## Logs and diagnostics

- Check application/Passenger logs for startup errors and failed requests.
- Never log passwords, authorization headers, access tokens, SMTP credentials, VAPID private keys, full database URLs, signed file URLs, or uploaded file contents.
- Correlate a user report with timestamp, route, HTTP status, and a safe request identifier where available.
- Current structured request-ID logging is a known gap; do not assume a request ID is available in all logs.

## Push notification checks

See [WEB_PUSH.md](WEB_PUSH.md). Web Push and opt-in email use a transactional outbox. Schedule `python -m app.notification_dispatcher --limit 20` through cron or a process scheduler, keep its logs outside the public web root, and monitor pending/retry/dead jobs. Verify SMTP TLS and sender settings before users enable email. A successful provider response is not a guarantee that the device displayed the notification or the email reached the inbox.

## Backup and recovery

- Back up PostgreSQL and private uploads on a schedule appropriate to the business.
- Keep backups outside the public web root with restricted permissions.
- Record retention and recovery ownership.
- Verify backup readability regularly and perform restore drills into a separate environment.
- Restoring source code does not reverse a database migration. Follow the database recovery plan.

## Incident response

1. Identify whether the issue is frontend, API process, database, storage, or external provider.
2. Check liveness and readiness separately.
3. Preserve relevant logs and timestamps without copying secrets.
4. Avoid repeated SMS/payment/provider actions when the external outcome is uncertain.
5. For database issues, stop schema-changing actions and confirm the current revision and backup.
6. Apply only reviewed fixes; verify with targeted tests and role-specific smoke checks.
7. Record the root cause, impact, recovery action, and any follow-up work.

## Known operational gaps

- The notification outbox dispatcher must be scheduled and monitored by the hosting environment; the API does not run a permanent worker process.
- Structured request-ID logging and production monitoring/alerting remain incomplete.
- Actual cPanel and production PostgreSQL verification must be recorded separately from local or simulated tests.
