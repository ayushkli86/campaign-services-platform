import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText } from "../lib/format";
import { ConfirmDialog, DataTable, EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { QueryPanel } from "../components/QueryPanel";
import { useToast } from "../components/Toast";
import { PushNotificationSettings } from "../components/PushNotificationSettings";
import { NotificationPreferences } from "../components/NotificationPreferences";
import { useAuth } from "../lib/auth";

type NotificationRow = {
  id: number;
  title: string;
  body: string;
  kind: string;
  request_id: number | null;
  is_read: boolean;
  created_at: string;
};

type DeliveryReport = {
  summary: Record<"pending" | "processing" | "retry" | "sent" | "dead" | "cancelled", number>;
  items: {
    id: number;
    user_id: number;
    channel: string;
    category: string;
    status: string;
    attempts: number;
    max_attempts: number;
    last_error: string;
    created_at: string;
    sent_at: string | null;
    delivery_attempts: { attempt_number: number; result: string; provider_status: number | null; error_code: string; attempted_at: string }[];
  }[];
};

type ContactRow = {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  is_read: boolean;
  status: "new" | "reviewed" | "converted" | "closed";
  converted_to_client_id: number | null;
  matched_client: { id: number; name: string; role: string } | null;
  created_at: string;
  handled_at: string | null;
};

type RevisionRow = {
  id: number;
  request_id: number;
  public_id: string;
  title: string;
  body: string;
  resolved: boolean;
  requested_by: string | null;
  created_at: string;
};

export function AdminNotifications() {
  const toast = useToast();
  const { user } = useAuth();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const query = useApiQuery<NotificationRow[]>(
    ["admin", "notifications"], "/admin/notifications", { unread_only: unreadOnly }, true, true,
  );
  const markRead = useApiMutation<{ is_read: boolean }, number>(
    (id) => api.post(`/admin/notifications/${id}/read`),
    {
      invalidate: [["admin", "notifications"]],
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const markAll = useApiMutation<{ updated: boolean }, void>(
    () => api.post("/admin/notifications/read-all"),
    {
      invalidate: [["admin", "notifications"]],
      onSuccess: () => toast.push("All notifications marked as read."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const rows = query.data ?? [];
  const unreadCount = unreadOnly ? rows.length : rows.filter((row) => !row.is_read).length;
  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Notifications"
        description="Operational updates for requests, messages, files, campaigns and client activity."
        actions={
          <button
            className="cs-btn-secondary"
            type="button"
            disabled={unreadCount === 0 || markAll.isPending}
            onClick={() => setConfirmAll(true)}
          >
            Mark all as read
          </button>
        }
      />
      <section className="cs-panel overflow-hidden">
        <PushNotificationSettings />
        <NotificationPreferences />
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex w-fit rounded-md border border-line bg-slate-50 p-0.5" role="tablist" aria-label="Filter notifications">
            <button type="button" role="tab" aria-selected={!unreadOnly}
              className={`rounded px-3 py-1.5 text-xs font-semibold ${unreadOnly ? "text-muted hover:text-ink" : "bg-white text-ink shadow-sm"}`}
              onClick={() => setUnreadOnly(false)}>All</button>
            <button type="button" role="tab" aria-selected={unreadOnly}
              className={`rounded px-3 py-1.5 text-xs font-semibold ${unreadOnly ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
              onClick={() => setUnreadOnly(true)}>Unread {unreadCount > 0 ? `(${unreadCount})` : ""}</button>
          </div>
          <p className="text-xs text-muted">{rows.length} notification{rows.length === 1 ? "" : "s"} · {unreadCount} unread</p>
        </div>
        <QueryPanel query={query} empty={<EmptyState title="No notifications" description="Activity from your projects will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "when", header: "When", cell: (row) => dateText(row.created_at) },
                { key: "kind", header: "Type", cell: (row) => <StatusBadge value={row.kind} /> },
                { key: "title", header: "Title", cell: (row) => <span className={row.is_read ? "" : "font-semibold text-ink"}>{row.title}</span> },
                { key: "body", header: "Details", cell: (row) => row.body },
                { key: "request", header: "Request", cell: (row) => row.request_id ? `#${row.request_id}` : "—" },
                { key: "action", header: "Action", cell: (row) => row.is_read ? <span className="text-xs text-muted">Read</span> : (
                  <button className="cs-btn-secondary px-3 py-1.5 text-xs" type="button"
                    disabled={markRead.isPending} onClick={() => markRead.mutate(row.id)}>Mark read</button>
                ) },
              ]}
            />
          )}
        </QueryPanel>
      </section>
      {(user?.role === "admin" || user?.role === "super_admin") && <AdminDeliveryMonitor />}
      <ConfirmDialog
        open={confirmAll}
        title="Mark all notifications as read?"
        description="All unread notifications in your staff account will be marked as read."
        confirmLabel="Mark all read"
        busy={markAll.isPending}
        onClose={() => setConfirmAll(false)}
        onConfirm={() => { setConfirmAll(false); markAll.mutate(); }}
      />
    </>
  );
}

function AdminDeliveryMonitor() {
  const toast = useToast();
  const [status, setStatus] = useState("dead");
  const report = useApiQuery<DeliveryReport>(
    ["admin", "notification-deliveries", status], "/push/admin/deliveries",
    { status: status || undefined, limit: 100 }, true, true,
  );
  const retry = useApiMutation<{ id: number; status: string; max_attempts: number }, number>(
    (id) => api.post(`/push/admin/deliveries/${id}/retry`),
    {
      invalidate: [["admin", "notification-deliveries"]],
      onSuccess: () => toast.push("Delivery queued for another attempt."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const summary = report.data?.summary;
  const rows = report.data?.items ?? [];
  return (
    <section className="cs-panel overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink">Notification delivery health</h2>
          <p className="mt-1 text-xs text-muted">Push and opt-in email attempts, retries and failed jobs. Notification content remains private.</p>
        </div>
        <select aria-label="Delivery status" className="cs-input w-full sm:w-44" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="dead">Failed</option>
          <option value="retry">Waiting to retry</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="sent">Sent</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2 border-b border-line p-3 sm:grid-cols-3 lg:grid-cols-6">
        {(["pending", "processing", "retry", "sent", "dead", "cancelled"] as const).map((key) => (
          <div key={key} className="rounded-lg bg-slate-50 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{key === "dead" ? "Failed" : key === "retry" ? "Retry" : key}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{summary?.[key] ?? "—"}</p>
          </div>
        ))}
      </div>
      <QueryPanel query={report}>
        {(data) => data.items.length === 0 ? (
          <EmptyState title="No delivery jobs" description="Push or email jobs appear here when an account has enabled the channel and meets its delivery requirements." />
        ) : (
          <DataTable
            rows={data.items}
            rowKey={(row) => row.id}
            columns={[
              { key: "created", header: "Created", cell: (row) => dateText(row.created_at) },
              { key: "user", header: "Account", cell: (row) => `#${row.user_id}` },
              { key: "channel", header: "Channel", cell: (row) => <StatusBadge value={row.channel} /> },
              { key: "category", header: "Category", cell: (row) => <StatusBadge value={row.category} /> },
              { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
              { key: "attempts", header: "Attempts", cell: (row) => `${row.attempts}/${row.max_attempts}` },
              {
                key: "error",
                header: "Delivery history",
                cell: (row) => (
                  <div className="grid min-w-36 gap-1">
                    <span>{row.last_error || (row.sent_at ? "Provider accepted" : "—")}</span>
                    {row.delivery_attempts.map((attempt) => (
                      <span key={attempt.attempt_number} className="text-[11px] text-muted">
                        #{attempt.attempt_number} {attempt.result}
                        {attempt.provider_status ? ` · HTTP ${attempt.provider_status}` : ""}
                        {attempt.error_code ? ` · ${attempt.error_code}` : ""}
                      </span>
                    ))}
                  </div>
                ),
              },
              { key: "action", header: "Action", cell: (row) => row.status === "dead" ? (
                <button type="button" className="cs-btn-secondary px-3 py-1.5 text-xs" disabled={retry.isPending} onClick={() => retry.mutate(row.id)}>Retry</button>
              ) : <span className="text-xs text-muted">—</span> },
            ]}
          />
        )}
      </QueryPanel>
    </section>
  );
}

export function AdminContactMessages() {
  const toast = useToast();
  const [converting, setConverting] = useState<ContactRow | null>(null);
  const [closing, setClosing] = useState<ContactRow | null>(null);
  const [closeReason, setCloseReason] = useState("");
  const [password, setPassword] = useState("");
  const [organization, setOrganization] = useState("");
  const query = useApiQuery<ContactRow[]>(["admin", "contact-messages"], "/admin/contact-messages");

  const review = useApiMutation<{ id: number; status: string }, number>(
    (id) => api.post("/admin/contact-messages/" + id + "/review"),
    {
      invalidate: [["admin", "contact-messages"]],
      onSuccess: () => toast.push("Enquiry marked as reviewed."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const close = useApiMutation<{ id: number; status: string }, { id: number; reason: string }>(
    ({ id, reason }) => api.post("/admin/contact-messages/" + id + "/close", { reason }),
    {
      invalidate: [["admin", "contact-messages"]],
      onSuccess: () => {
        toast.push("Enquiry closed and reason recorded.");
        setClosing(null);
        setCloseReason("");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const convert = useApiMutation<
    { message_id: number; status: string; client: { id: number; name: string; email: string }; created: boolean },
    { id: number; existing_client_id?: number; password?: string; organization?: string }
  >(
    ({ id, ...values }) => api.post("/admin/contact-messages/" + id + "/convert", values),
    {
      invalidate: [["admin", "contact-messages"], ["admin", "clients"], ["admin", "overview"]],
      onSuccess: (result) => {
        toast.push(result.created ? "Enquiry converted and client account created." : "Enquiry linked to the existing client.");
        setConverting(null);
        setPassword("");
        setOrganization("");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Client acquisition"
        title="Contact enquiries"
        description="Review new enquiries, identify existing clients and convert qualified enquiries into client accounts."
      />
      <section className="cs-panel overflow-hidden">
        <QueryPanel query={query} empty={<EmptyState title="No enquiries" description="New public contact submissions will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "when", header: "Received", cell: (row) => dateText(row.created_at) },
                { key: "from", header: "Contact", cell: (row) => <><span className="font-semibold">{row.name}</span><br /><span className="text-xs text-muted">{row.email}</span></> },
                { key: "subject", header: "Subject", cell: (row) => row.subject },
                { key: "message", header: "Enquiry", cell: (row) => <span className="whitespace-pre-wrap">{row.message}</span> },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status || (row.is_read ? "reviewed" : "new")} /> },
                { key: "account", header: "Account match", cell: (row) => row.matched_client
                  ? <span className="text-xs">{row.matched_client.name}<br /><span className="text-muted">{row.matched_client.role === "client" ? "Existing client" : "Email belongs to " + row.matched_client.role}</span></span>
                  : <span className="text-xs text-muted">No matching account</span> },
                { key: "actions", header: "Next action", cell: (row) => (
                  <div className="flex min-w-40 flex-wrap gap-2">
                    {row.status === "new" && (
                      <button className="cs-btn-secondary px-3 py-1.5 text-xs" type="button" disabled={review.isPending} onClick={() => review.mutate(row.id)}>Mark reviewed</button>
                    )}
                    {row.status !== "converted" && row.status !== "closed" && (
                      row.matched_client?.role === "client" ? (
                        <button className="cs-btn-primary px-3 py-1.5 text-xs" type="button" disabled={convert.isPending} onClick={() => convert.mutate({ id: row.id, existing_client_id: row.matched_client!.id })}>Attach client</button>
                      ) : row.matched_client ? (
                        <span className="text-xs text-muted">Resolve account conflict</span>
                      ) : (
                        <button className="cs-btn-primary px-3 py-1.5 text-xs" type="button" onClick={() => { setConverting(row); setPassword(""); setOrganization(""); }}>Create client</button>
                      )
                    )}
                    {row.status !== "converted" && row.status !== "closed" && (
                      <button className="cs-btn-secondary px-3 py-1.5 text-xs" type="button" onClick={() => { setClosing(row); setCloseReason(""); }}>Close</button>
                    )}
                    {row.status === "converted" && row.converted_to_client_id && <span className="text-xs text-muted">Client #{row.converted_to_client_id}</span>}
                  </div>
                )},
              ]}
            />
          )}
        </QueryPanel>
      </section>
      {converting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConverting(null); }}>
          <form
            className="cs-panel overflow-hidden w-full max-w-lg space-y-4 p-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (password.length < 12) return;
              convert.mutate({ id: converting.id, password, organization });
            }}
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Convert enquiry</p>
              <h2 className="mt-1 text-lg font-semibold">Create client account</h2>
              <p className="mt-1 text-sm text-muted">{converting.name} · {converting.email}</p>
            </div>
            <label className="block text-sm font-medium">Organisation (optional)
              <input className="cs-input mt-1" value={organization} maxLength={160} onChange={(event) => setOrganization(event.target.value)} />
            </label>
            <label className="block text-sm font-medium">Temporary password
              <input className="cs-input mt-1" type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <p className="text-xs leading-relaxed text-muted">Use a unique temporary password and share it with the client through a secure channel. No email or SMS will be sent automatically.</p>
            <div className="flex justify-end gap-2">
              <button className="cs-btn-secondary" type="button" onClick={() => setConverting(null)}>Cancel</button>
              <button className="cs-btn-primary" type="submit" disabled={convert.isPending || password.length < 12}>{convert.isPending ? "Creating…" : "Create account and convert"}</button>
            </div>
          </form>
        </div>
      )}
      {closing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setClosing(null); }}>
          <form
            className="cs-panel overflow-hidden w-full max-w-lg space-y-4 p-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (closeReason.trim().length < 3) return;
              close.mutate({ id: closing.id, reason: closeReason.trim() });
            }}
          >
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Close enquiry</p>
              <h2 className="mt-1 text-lg font-semibold">{closing.name}</h2>
              <p className="mt-1 text-sm text-muted">{closing.subject} · {closing.email}</p>
            </div>
            <label className="block text-sm font-medium">Reason for closing
              <textarea className="cs-input mt-1 min-h-24" minLength={3} maxLength={500} required value={closeReason} onChange={(event) => setCloseReason(event.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <button className="cs-btn-secondary" type="button" onClick={() => setClosing(null)}>Cancel</button>
              <button className="cs-btn-primary" type="submit" disabled={close.isPending || closeReason.trim().length < 3}>{close.isPending ? "Closing…" : "Close enquiry"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

export function AdminRevisions() {
  const toast = useToast();
  const query = useApiQuery<RevisionRow[]>(["admin", "revisions"], "/admin/revisions", { unresolved_only: true });
  const resolve = useApiMutation<{ resolved: boolean }, number>(
    (id) => api.post(`/admin/revisions/${id}/resolve`),
    {
      invalidate: [["admin", "revisions"], ["admin", "queues"], ["admin", "overview"]],
      onSuccess: () => toast.push("Revision acknowledged. The project is back in progress."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Revision requests"
        description="Client revision requests awaiting acknowledgement. Resolving returns the project to working and notifies the client."
      />
      <section className="cs-panel overflow-hidden">
        <QueryPanel query={query} empty={<EmptyState title="No open revisions" description="Unresolved revision requests will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "when", header: "Requested", cell: (row) => dateText(row.created_at) },
                { key: "request", header: "Request", cell: (row) => <>{row.public_id}<br /><span className="text-xs text-muted">{row.title}</span></> },
                { key: "by", header: "Requested by", cell: (row) => row.requested_by || "Client" },
                { key: "body", header: "Details", cell: (row) => <span className="whitespace-pre-wrap">{row.body}</span> },
                {
                  key: "action",
                  header: "Action",
                  cell: (row) => (
                    <button
                      className="cs-btn-secondary"
                      type="button"
                      disabled={resolve.isPending}
                      onClick={() => {
                        if (window.confirm(`Acknowledge the revision for ${row.public_id}?`)) resolve.mutate(row.id);
                      }}
                    >
                      Acknowledge
                    </button>
                  ),
                },
              ]}
            />
          )}
        </QueryPanel>
      </section>
    </>
  );
}
