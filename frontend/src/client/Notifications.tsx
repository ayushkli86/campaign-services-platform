import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  Mail,
  MessageSquare,
  MessageSquareText,
  PackageCheck,
  Paperclip,
  Receipt,
  RotateCcw,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, relativeTime } from "../lib/format";
import type { AppNotification } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, EmptyState, PageHeader } from "../components/ui";
import { useToast } from "../components/Toast";
import { PushNotificationSettings } from "../components/PushNotificationSettings";
import { NotificationPreferences } from "../components/NotificationPreferences";
import GradientButton from "../components/kokonutui/gradient-button";
import ParticleButton from "../components/kokonutui/particle-button";

const kindMeta: Record<string, { icon: LucideIcon; tone: string }> = {
  request: { icon: ClipboardList, tone: "bg-sky-50 text-sky-700 ring-sky-100" },
  status: { icon: Activity, tone: "bg-indigo-50 text-indigo-700 ring-indigo-100" },
  plan: { icon: CalendarClock, tone: "bg-slate-100 text-slate-600 ring-slate-200" },
  completed: { icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  message: { icon: MessageSquare, tone: "bg-violet-50 text-violet-700 ring-violet-100" },
  sms: { icon: MessageSquareText, tone: "bg-sky-50 text-sky-700 ring-sky-100" },
  file: { icon: Paperclip, tone: "bg-amber-50 text-amber-700 ring-amber-100" },
  deliverable: { icon: PackageCheck, tone: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  revision: { icon: RotateCcw, tone: "bg-orange-50 text-orange-700 ring-orange-100" },
  quotation: { icon: FileText, tone: "bg-indigo-50 text-indigo-700 ring-indigo-100" },
  invoice: { icon: Receipt, tone: "bg-amber-50 text-amber-700 ring-amber-100" },
  payment: { icon: Wallet, tone: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  contact: { icon: Mail, tone: "bg-sky-50 text-sky-700 ring-sky-100" },
  info: { icon: Bell, tone: "bg-slate-100 text-slate-600 ring-slate-200" },
  important: { icon: Bell, tone: "bg-amber-50 text-amber-700 ring-amber-200" },
  urgent: { icon: Bell, tone: "bg-rose-50 text-rose-700 ring-rose-200" },
};

function kindFor(kind: string) {
  return kindMeta[kind] ?? kindMeta.info;
}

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

  const loaded = notifications.data;
  const rows = loaded ?? [];
  const unreadCount = unreadOnly ? rows.length : rows.filter((item) => !item.is_read).length;
  const hasUnread = loaded ? unreadCount > 0 : false;
  const totalCount = unreadOnly ? null : rows.length;

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Notifications"
        description="Updates about quotations, files, messages and campaigns."
        actions={
          <GradientButton
            className="h-10 rounded-xl px-4 text-sm"
            type="button"
            disabled={!hasUnread || markAll.isPending}
            onClick={() => setConfirmAll(true)}
            icon={<Check size={15} />}
          >
            Mark all as read
          </GradientButton>
        }
      />

      <section className="cs-panel overflow-hidden">
        <PushNotificationSettings />
        <NotificationPreferences />
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="inline-flex w-fit rounded-md border border-line bg-slate-50 p-0.5"
            role="tablist"
            aria-label="Filter notifications"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!unreadOnly}
              className={`rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                unreadOnly ? "text-muted hover:text-ink" : "bg-white text-ink shadow-sm"
              }`}
              onClick={() => setUnreadOnly(false)}
            >
              All
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={unreadOnly}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                unreadOnly ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
              }`}
              onClick={() => setUnreadOnly(true)}
            >
              Unread
              {unreadCount > 0 && (
                <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold leading-4 text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          </div>
          <p className="text-xs text-muted">
            {totalCount === null
              ? `${rows.length} unread notification${rows.length === 1 ? "" : "s"}`
              : `${totalCount} notification${totalCount === 1 ? "" : "s"} · ${unreadCount} unread`}
          </p>
        </div>

        <QueryPanel query={notifications}>
          {(list) =>
            list.length === 0 ? (
              <EmptyState
                title={unreadOnly ? "You're all caught up" : "No notifications yet"}
                description={
                  unreadOnly
                    ? "There are no unread notifications right now."
                    : "Updates about your requests, files and messages will appear here."
                }
                action={
                  unreadOnly ? (
                    <GradientButton className="h-9 rounded-xl px-3 text-xs" type="button" onClick={() => setUnreadOnly(false)}>
                      View all notifications
                    </GradientButton>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y divide-line">
                {list.map((item) => {
                  const meta = kindFor(item.kind);
                  const Icon = meta.icon;
                  return (
                    <li
                      key={item.id}
                      className={`relative flex gap-3 px-4 py-4 transition-colors hover:bg-slate-50/70 sm:gap-4 sm:px-5 ${
                        item.is_read ? "" : "bg-brand-50/40"
                      }`}
                    >
                      {!item.is_read && (
                        <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-brand-600" />
                      )}
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-1 ${meta.tone}`}
                      >
                        <Icon size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="font-display text-sm font-bold leading-snug text-ink">{item.title}</h3>
                            <p className="mt-0.5 text-xs text-muted">
                              <span className={`font-semibold ${item.kind === "urgent" ? "text-rose-700" : item.kind === "important" ? "text-amber-700" : "text-slate-500"}`}>{label(item.kind)}</span>
                              <span className="mx-1.5" aria-hidden>
                                ·
                              </span>
                              <span title={dateText(item.created_at)}>{relativeTime(item.created_at)}</span>
                            </p>
                          </div>
                          {!item.is_read && (
                            <span
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600"
                              role="img"
                              aria-label="Unread"
                            />
                          )}
                        </div>
                        {item.body && (
                          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{item.body}</p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                          {item.request_id && (
                            <Link
                              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
                              to={`/client/projects/${item.request_id}`}
                            >
                              View request
                              <ArrowRight size={13} />
                            </Link>
                          )}
                          {!item.is_read && (
                            <ParticleButton
                              size="sm"
                              variant="ghost"
                              particles={false}
                              className="h-8 min-h-8 rounded-lg px-2 text-xs text-muted hover:text-ink"
                              disabled={markRead.isPending}
                              onClick={() => markRead.mutateAsync(item.id)}
                              pendingLabel="Marking read"
                              successLabel="Read"
                              errorLabel="Try again"
                            >
                              <Check size={13} />
                              Mark as read
                            </ParticleButton>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          }
        </QueryPanel>
      </section>

      <ConfirmDialog
        open={confirmAll}
        title="Mark all notifications as read?"
        description="All unread notifications in your account will be marked read."
        confirmLabel="Mark all read"
        busy={markAll.isPending}
        onClose={() => setConfirmAll(false)}
        onConfirm={() => { setConfirmAll(false); markAll.mutate(); }}
      />
    </>
  );
}
