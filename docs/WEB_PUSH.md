# Push and email notifications

## Status

Web Push is implemented in the current application code, but production readiness is **not verified**. The API requires a VAPID public/private key pair and a working HTTPS origin. No production subscription, provider delivery, or phone end-to-end test is claimed by this document.

In-app notifications remain the durable application inbox. Web Push is an optional device alert that directs the user back to the authenticated application.

## Current implementation

- API router: `backend/app/push.py`, mounted under `/api/v1/push`.
- Database models: `PushSubscription`, `NotificationPreference`, `NotificationOutbox`, and `NotificationDeliveryAttempt` in `backend/app/models.py`.
- Migration: `f6a7b8c9d0e1_add_web_push_subscriptions.py`, based on `e5f6a7b8c9d0`.
- Preference migration: `a7b8c9d0e1f2_add_notification_preferences.py`.
- Durable delivery migration: `b8c9d0e1f2a3_add_notification_outbox.py`.
- Email opt-in migration: `c9d0e1f2a3b4_add_email_notification_preference.py`.
- Browser service worker: `frontend/public/sw.js`.
- Settings UI: `frontend/src/components/PushNotificationSettings.tsx` and `frontend/src/components/NotificationPreferences.tsx`.
- Sender library: `pywebpush` (declared in `backend/requirements.txt`).
- Email transport: standard-library SMTP adapter in `backend/app/email_delivery.py`.
- Push is disabled unless both VAPID keys are configured, the user has enabled push, the event category is enabled, and at least one device subscription exists.

## API endpoints

All endpoints use the `/api/v1` prefix.

| Method | Path | Authentication | Purpose |
| --- | --- | --- | --- |
| GET | `/push/config` | Public | Returns whether push is configured and the public VAPID key |
| GET | `/push/status` | Signed-in user | Reports whether the current account has a stored subscription |
| GET | `/push/preferences` | Signed-in user | Returns the current account's channel and category preferences |
| PUT | `/push/preferences` | Signed-in user | Updates the current account's channel and category preferences |
| POST | `/push/subscribe` | Signed-in user | Creates or updates a browser subscription |
| POST | `/push/unsubscribe` | Signed-in user | Removes the current user's matching endpoint |

The browser obtains permission only after an explicit user action. It registers `/sw.js`, subscribes with `userVisibleOnly: true` and the public application server key, then posts the subscription JSON to the API. The API validates the endpoint host and stores the endpoint and encryption keys against the authenticated account. The subscribe endpoint enables the push channel for that account; the user can disable an individual device from the same control.

The service worker displays generic lock-screen-safe content and validates click destinations as same-origin relative paths. Each outbox job carries a stable notification ID so duplicate delivery attempts replace only that notification rather than collapsing all notifications into one browser notification. Clicking a notification opens or focuses the application at the related in-app destination.

## Configuration

Set these server-side environment variables:

| Variable | Description |
| --- | --- |
| `VAPID_PUBLIC_KEY` | Public application server key; exposed to the browser |
| `VAPID_PRIVATE_KEY` | Private signing key; secret, server-side only |
| `VAPID_SUBJECT` | Contact URI, normally a `mailto:` address |

Generate a key pair using the documented `pywebpush` tooling or another trusted VAPID key generator. Store the private key in the hosting environment's secret configuration. Never commit it, expose it through a `VITE_*` variable, or include it in client responses. Configure both keys together. The current API returns push as disabled if either key is absent.

The site must be served over HTTPS in production. Browser permission should be requested from a user gesture, not automatically on page load.

## Delivery behavior

The shared `notify()` helper writes the in-app notification and opted-in channel outbox rows in the same business transaction. Push jobs are created per subscribed device; email jobs are created once per user. A rollback removes all staged rows. Outbox rows contain only generic text and a safe in-app destination, never the original message or financial details.

The dispatcher is a separate, one-shot process: `python -m app.notification_dispatcher --limit 20`. It handles both Web Push and opted-in email jobs. Schedule it with cron or a process scheduler. It claims due jobs with database row locks, uses a five-minute lease, records each attempt, retries transient failures with bounded backoff, and removes expired push subscriptions after provider 404/410 responses. Delivery is at-least-once, so a crash after provider acceptance but before recording success can produce a duplicate message.

Example cron entry, adjusted to the hosting paths:

```cron
* * * * * cd /home/ACCOUNT/backend && /home/ACCOUNT/virtualenv/backend/3.12/bin/python -m app.notification_dispatcher --limit 20 >> /home/ACCOUNT/private-logs/notification-dispatcher.log 2>&1
```

Use an absolute virtualenv Python path and a log directory outside the public web root. Monitor the outbox for jobs in `retry` or `dead` state. The dispatcher exits cleanly with `disabled: true` if VAPID is not configured.

Push and email content are deliberately generic. Sensitive message, finance, and project details stay behind authentication and must not be placed in lock-screen or email notification bodies.

User preferences independently control the in-app inbox, push channel, email channel, and categories: requests, messages, files, billing, SMS campaigns, announcements, operations, and promotions. Promotions default off. Push and email are opt-in for new accounts. Existing device subscriptions are migrated with push enabled to preserve previously granted consent. Email stays off unless the user enables it and SMTP is configured.

## Privacy and account lifecycle

Subscriptions are associated with a user account and are removed through the authenticated unsubscribe endpoint. Users should be able to disable push on each device. Deactivating an account should prevent further sends; account deletion cascades through the subscription foreign key.

The current schema stores endpoint URLs and browser encryption keys in the application database. Restrict database and backup access. Review whether field-level encryption and a retention policy are required for the deployment's threat model.

## Verification checklist

- [ ] HTTPS works on the final domain and `/sw.js` is served with the expected scope.
- [ ] VAPID public and private keys are configured as a matching pair.
- [ ] The `pywebpush` dependency is installed in the production virtualenv.
- [ ] Alembic revision `f6a7b8c9d0e1` is applied to the target database.
- [ ] Alembic revisions `a7b8c9d0e1f2` and `b8c9d0e1f2a3` are applied to the target database.
- [ ] Alembic revision `c9d0e1f2a3b4` is applied to the target database.
- [ ] The notification dispatcher is scheduled and its log/outbox state is monitored.
- [ ] User channel and category preferences are persisted and respected.
- [ ] SMTP sender and TLS configuration are verified before enabling email notification delivery.
- [ ] A signed-in user can enable push on a supported browser.
- [ ] The subscription is visible in `/push/status` for that same account.
- [ ] A test notification reaches the intended device.
- [ ] Unsubscribe removes the device subscription and later notifications stop.
- [ ] Expired endpoint cleanup, retry attempts and permanent failures are observed.
- [ ] Tests cover commit/rollback behavior, category preferences, retry handling and multiple devices.

Until these checks are completed on the actual hosting environment, describe push as locally implemented and awaiting production configuration/verification.
