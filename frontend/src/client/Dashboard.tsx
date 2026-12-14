import { Link } from "react-router-dom";
import { ArrowRight, Bell, ClipboardList, FileText, Wallet } from "lucide-react";
import { useApiQuery } from "../lib/query";
import type { AppNotification, Invoice, Project, Quotation } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, PageHeader, SectionCard, StatCard, StatusBadge } from "../components/ui";
import { dateText, money, relativeTime } from "../lib/format";

const IN_PROGRESS = ["working", "internal_review", "client_review", "revision_requested", "on_hold"];

function ProjectStatusOverview({ projects }: { projects: Project[] }) {
  const groups = [
    { label: "In progress", count: projects.filter((item) => ["working", "internal_review"].includes(item.status)).length, color: "bg-indigo-500", dot: "bg-indigo-500" },
    { label: "Awaiting your input", count: projects.filter((item) => ["information_required", "client_review", "revision_requested"].includes(item.status)).length, color: "bg-amber-500", dot: "bg-amber-500" },
    { label: "In queue", count: projects.filter((item) => !["working", "internal_review", "information_required", "client_review", "revision_requested", "finished", "on_hold"].includes(item.status)).length, color: "bg-sky-500", dot: "bg-sky-500" },
    { label: "On hold", count: projects.filter((item) => item.status === "on_hold").length, color: "bg-slate-400", dot: "bg-slate-400" },
    { label: "Completed", count: projects.filter((item) => item.status === "finished").length, color: "bg-emerald-500", dot: "bg-emerald-500" },
  ];

  return (
    <section className="cs-panel mt-6 p-5 sm:p-6" aria-labelledby="project-status-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="project-status-heading" className="font-display text-base font-bold">Project overview</h2>
          <p className="mt-1 text-sm text-muted">A live breakdown of your service requests.</p>
        </div>
        <span className="rounded-full border border-line bg-slate-50 px-3 py-1 text-xs font-semibold text-muted">{projects.length} total</span>
      </div>
      <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={groups.map((group) => `${group.label}: ${group.count}`).join(", ")}>
        {projects.length > 0 && groups.map((group) => group.count > 0 ? (
          <span key={group.label} className={`${group.color} transition-[width] duration-300`} style={{ width: `${(group.count / projects.length) * 100}%` }} />
        ) : null)}
      </div>
      <div className="mt-4 grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-5">
        {groups.map((group) => (
          <div key={group.label} className="flex min-w-0 items-center gap-2.5">
            <span className={`size-2.5 shrink-0 rounded-full ${group.dot}`} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-xs text-muted">{group.label}</span>
            <span className="text-sm font-semibold tabular-nums">{group.count}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ClientDashboard() {
  const projects = useApiQuery<Project[]>(["client", "projects"], "/client/projects", undefined, true, true);
  const quotations = useApiQuery<Quotation[]>(["client", "quotations"], "/client/quotations", undefined, true, true);
  const invoices = useApiQuery<Invoice[]>(["client", "invoices"], "/client/invoices", undefined, true, true);
  const notifications = useApiQuery<AppNotification[]>(
    ["client", "notifications"], "/client/notifications", { unread_only: true }, true, true,
  );
  const pendingQuotes = (quotations.data ?? []).filter((quote) => quote.status === "sent");
  const outstanding = (invoices.data ?? []).reduce((total, doc) => total + Number(doc.balance || 0), 0);

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Dashboard"
        description="Your requests, decisions and invoices in one place."
        actions={
          <>
            <Link to="/client/messages" className="cs-btn-secondary">Messages</Link>
            <Link to="/client/request-service" className="cs-btn-primary">New request</Link>
          </>
        }
      />

      {(pendingQuotes.length > 0 || outstanding > 0) && (
        <div className="mb-6 grid gap-4 rounded-xl border border-amber-200/80 bg-amber-50/60 p-5 sm:grid-cols-2 sm:p-6">
          {pendingQuotes.length > 0 && (
            <div className="flex items-start gap-3">
              <FileText size={18} className="mt-0.5 shrink-0 text-amber-700" />
              <div className="text-sm">
                <p className="font-semibold text-amber-900">
                  {pendingQuotes.length} quotation{pendingQuotes.length === 1 ? "" : "s"} waiting for you
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
                  Review the price and accept or reject before work can begin.
                </p>
                <Link className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-amber-900 underline" to="/client/quotations">
                  Review quotations
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}
          {outstanding > 0 && (
            <div className="flex items-start gap-3 sm:border-l sm:border-amber-200 sm:pl-4">
              <Wallet size={18} className="mt-0.5 shrink-0 text-amber-700" />
              <div className="text-sm">
                <p className="font-semibold text-amber-900">{money(outstanding)} outstanding</p>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
                  Check your invoices for amounts due and payment status.
                </p>
                <Link className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-amber-900 underline" to="/client/invoices">
                  View invoices
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}
        </div>
      )}

      <QueryPanel query={projects}>
        {(data) => (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard label="Total requests" value={data.length} hint="All time" />
              <StatCard
                label="In progress"
                value={data.filter((item) => IN_PROGRESS.includes(item.status)).length}
                hint="Active work"
              />
              <StatCard
                label="Completed"
                value={data.filter((item) => item.status === "finished").length}
                hint="Delivered"
              />
              <QueryPanel query={notifications}>
                {(notes) => (
                  <StatCard
                    label="Unread notifications"
                    value={notes.length}
                    hint={notes.length > 0 ? "Needs your attention" : "You're all caught up"}
                  />
                )}
              </QueryPanel>
            </div>

            <ProjectStatusOverview projects={data} />

            <div className="mt-5 grid gap-4 sm:mt-7 sm:gap-6 lg:grid-cols-[1.5fr_0.9fr]">
              <SectionCard
                title="Recent requests"
                description="Your latest service requests"
                actions={
                  <Link className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700" to="/client/projects">
                    View all
                    <ArrowRight size={14} />
                  </Link>
                }
                padded={false}
              >
                <DataTable
                  rows={data.slice(0, 8)}
                  emptyTitle="No requests yet"
                  emptyDescription="Submit a service request to get started."
                  rowKey={(row) => row.id}
                  columns={[
                    {
                      key: "id",
                      header: "Reference",
                      cell: (row) => (
                        <Link className="font-semibold text-brand-600 hover:text-brand-700" to={`/client/projects/${row.id}`}>
                          {row.public_id}
                        </Link>
                      ),
                    },
                    {
                      key: "title",
                      header: "Title",
                      cell: (row) => (
                        <Link className="font-medium hover:text-brand-700" to={`/client/projects/${row.id}`}>
                          {row.title}
                        </Link>
                      ),
                    },
                    { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                    { key: "created", header: "Created", cell: (row) => <span className="whitespace-nowrap text-muted">{dateText(row.created_at)}</span> },
                  ]}
                />
              </SectionCard>

              <div className="grid gap-5">
                <SectionCard
                  title="Pending quotations"
                  description="Waiting for your decision"
                  actions={
                    <Link className="text-sm font-semibold text-brand-600 hover:text-brand-700" to="/client/quotations">
                      All
                    </Link>
                  }
                >
                  <QueryPanel query={quotations} empty={<EmptyState title="No quotations" description="Quotations will appear here when issued." />}>
                    {(quotes) => {
                      const pending = quotes.filter((quote) => quote.status === "sent");
                      if (pending.length === 0) {
                        return <EmptyState title="Nothing to decide" description="No quotations are waiting for your approval." />;
                      }
                      return (
                        <ul className="grid gap-2">
                          {pending.map((quote) => (
                            <li key={quote.id}>
                              <Link
                                to="/client/quotations"
                                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm transition-all duration-150 hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-sm"
                              >
                                <span className="font-medium">{quote.public_id}</span>
                                <span className="font-semibold">{money(quote.total, quote.currency)}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      );
                    }}
                  </QueryPanel>
                </SectionCard>

                <SectionCard title="Outstanding balance" description="Across your invoices">
                  <QueryPanel query={invoices}>
                    {(docs) => {
                      const balance = docs.reduce((total, doc) => total + Number(doc.balance || 0), 0);
                      const currency = docs[0]?.currency ?? "NPR";
                      return (
                        <>
                          <p className={`font-display text-2xl font-bold ${balance > 0 ? "text-danger" : "text-brand-700"}`}>
                            {money(balance, currency)}
                          </p>
                          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted">
                            <Wallet size={14} />
                            {balance > 0 ? "Balance remaining" : "All invoices settled"}
                          </p>
                          <Link className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700" to="/client/invoices">
                            View invoices
                            <ArrowRight size={14} />
                          </Link>
                        </>
                      );
                    }}
                  </QueryPanel>
                </SectionCard>

                <SectionCard
                  title="Recent updates"
                  description="Unread notifications"
                  actions={
                    <Link className="text-sm font-semibold text-brand-600 hover:text-brand-700" to="/client/notifications">
                      All
                    </Link>
                  }
                >
                  <QueryPanel query={notifications} empty={<EmptyState title="No unread updates" description="New status changes and messages will appear here." />}>
                    {(notes) =>
                      notes.length === 0 ? (
                        <EmptyState title="No unread updates" description="New status changes and messages will appear here." />
                      ) : (
                        <ul className="grid gap-2">
                          {notes.slice(0, 4).map((note) => (
                            <li key={note.id} className="rounded-xl border border-line bg-white px-4 py-3 text-sm transition-colors hover:border-brand-200">
                              <p className="font-medium">{note.title}</p>
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                                <Bell size={12} />
                                <span title={dateText(note.created_at)}>{relativeTime(note.created_at)}</span>
                              </p>
                              {note.request_id && (
                                <Link className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700" to={`/client/projects/${note.request_id}`}>
                                  View request
                                  <ArrowRight size={12} />
                                </Link>
                              )}
                            </li>
                          ))}
                        </ul>
                      )
                    }
                  </QueryPanel>
                </SectionCard>
              </div>
            </div>

            {data.length === 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-5 text-sm text-muted shadow-panel">
                <ClipboardList size={16} className="text-brand-600" />
                <p>Start with a service request — the team will review it and follow up with a quotation.</p>
                <Link className="font-semibold text-brand-600 hover:text-brand-700" to="/client/request-service">
                  Request a service →
                </Link>
              </div>
            )}
          </>
        )}
      </QueryPanel>
    </>
  );
}
