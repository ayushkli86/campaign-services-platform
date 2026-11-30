import { useState } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label } from "../lib/format";
import type { AppNotification } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

export default function ClientNotifications() {
  const toast = useToast();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const notifications = useApiQuery<AppNotification[]>(
    ["client", "notifications"], "/client/notifications", { unread_only: unreadOnly }, true, true,
  );
  const markRead = useApiMutation<{ is_read: boolean }, number>(
    (id) => api.post(`/client/notifications/${id}/read`),
    {
      invalidate: [["client", "notifications"], ["client", "dashboard"]],
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const markAll = useApiMutation<{ updated: boolean }, void>(
    () => api.post("/client/notifications/read-all"),
    {
      invalidate: [["client", "notifications"], ["client", "dashboard"]],
      onSuccess: () => toast.push("All notifications marked as read."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Notifications"
        description="Updates about quotations, files, messages and campaigns."
        actions={<button className="cs-btn-secondary" type="button" onClick={() => setConfirmAll(true)}>Mark all as read</button>}
      />
      <div className="mb-4 flex items-center gap-2 text-sm">
        <input id="unread" type="checkbox" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} />
        <label htmlFor="unread">Unread only</label>
      </div>
      <QueryPanel query={notifications} empty={<EmptyState title="No notifications" description="There are no notifications to show." />}>
        {(rows) => (
          <div className="grid gap-3">
            {rows.map((item) => (
              <article key={item.id} className={`cs-panel p-5 ${item.is_read ? "" : "border-l-4 border-l-brand-600"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge value={item.is_read ? "read" : "unread"} />
                  <span className="text-xs text-muted">{label(item.kind)} · {dateText(item.created_at)}</span>
                </div>
                <h2 className="mt-3 font-display font-bold">{item.title}</h2>
                {item.body && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{item.body}</p>}
                {item.request_id && (
                  <Link className="mt-2 inline-block text-sm font-semibold text-brand-600" to={`/client/projects/${item.request_id}`}>
                    View request →
                  </Link>
                )}
                {!item.is_read && (
                  <button className="cs-btn-ghost mt-2" type="button" onClick={() => markRead.mutate(item.id)}>Mark as read</button>
                )}
              </article>
            ))}
          </div>
        )}
      </QueryPanel>
      <ConfirmDialog
        open={confirmAll}
        title="Mark all notifications as read?"
        description="All unread notifications in your account will be marked read."
        confirmLabel="Mark all read"
        onClose={() => setConfirmAll(false)}
        onConfirm={() => { setConfirmAll(false); markAll.mutate(); }}
      />
    </>
  );
}
