import { Link } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import type { AppNotification, Invoice, Project, Quotation } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, PageHeader, StatCard, StatusBadge } from "../components/ui";
import { dateText, money } from "../lib/format";

export default function ClientDashboard() {
  const projects = useApiQuery<Project[]>(["client", "projects"], "/client/projects");
  const quotations = useApiQuery<Quotation[]>(["client", "quotations"], "/client/quotations");
  const invoices = useApiQuery<Invoice[]>(["client", "invoices"], "/client/invoices");
  const notifications = useApiQuery<AppNotification[]>(["client", "notifications"], "/client/notifications", { unread_only: true });

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Dashboard"
        description="A live view of your requests, quotations, invoices and unread notifications."
        actions={<Link to="/client/request-service" className="cs-btn-primary">New request</Link>}
      />
      <QueryPanel query={projects}>
        {(data) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total requests" value={data.length} />
              <StatCard label="In progress" value={data.filter((item) => ["working", "internal_review", "client_review", "revision_requested", "on_hold"].includes(item.status)).length} />
              <StatCard label="Completed" value={data.filter((item) => item.status === "finished").length} />
              <QueryPanel query={notifications}>
                {(notes) => <StatCard label="Unread notifications" value={notes.length} />}
              </QueryPanel>
            </div>
            <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
              <section className="cs-panel">
                <div className="flex items-center justify-between border-b border-line px-5 py-4">
                  <h2 className="font-display font-bold">Recent requests</h2>
                  <Link to="/client/projects" className="text-sm font-semibold text-brand-600">View all</Link>
                </div>
                <div className="p-2">
                  <DataTable
                    rows={data.slice(0, 8)}
                    emptyTitle="No requests yet"
                    emptyDescription="Submit a service request to get started."
                    rowKey={(row) => row.id}
                    columns={[
                      { key: "id", header: "Reference", cell: (row) => <span className="font-medium">{row.public_id}</span> },
                      { key: "title", header: "Title", cell: (row) => row.title },
                      { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                      { key: "created", header: "Created", cell: (row) => <span className="text-muted">{dateText(row.created_at)}</span> },
                    ]}
                  />
                </div>
              </section>
              <div className="grid gap-5">
                <section className="cs-panel p-5">
                  <h2 className="font-display font-bold">Pending quotations</h2>
                  <QueryPanel query={quotations} empty={<EmptyState title="No quotations" description="Quotations will appear here when issued." />}>
                    {(quotes) => {
                      const pending = quotes.filter((quote) => quote.status === "sent");
                      if (pending.length === 0) return <EmptyState title="No quotations to decide" description="Nothing is waiting for your approval." />;
                      return (
                        <div className="mt-3 grid gap-2">
                          {pending.map((quote) => (
                            <Link key={quote.id} to="/client/quotations" className="flex items-center justify-between gap-3 rounded border border-line px-3 py-2 text-sm hover:border-brand-600">
                              <span>{quote.public_id}</span>
                              <span className="font-semibold">{money(quote.total, quote.currency)}</span>
                            </Link>
                          ))}
                        </div>
                      );
                    }}
                  </QueryPanel>
                </section>
                <section className="cs-panel p-5">
                  <h2 className="font-display font-bold">Outstanding balance</h2>
                  <QueryPanel query={invoices}>
                    {(docs) => (
                      <p className="mt-3 font-display text-2xl font-bold">
                        {money(docs.reduce((total, doc) => total + Number(doc.balance || 0), 0))}
                      </p>
                    )}
                  </QueryPanel>
                  <Link to="/client/invoices" className="mt-3 inline-block text-sm font-semibold text-brand-600">View invoices →</Link>
                </section>
              </div>
            </div>
          </>
        )}
      </QueryPanel>
    </>
  );
}
