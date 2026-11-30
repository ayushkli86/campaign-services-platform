import { useState } from "react";
import { Link } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import { dateText, label, money } from "../lib/format";
import type { AdminOverview } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, PageHeader, StatCard, StatusBadge } from "../components/ui";

export default function AdminDashboard() {
  const [period, setPeriod] = useState("30d");
  const overview = useApiQuery<AdminOverview>(["admin", "overview", period], "/admin/overview", { period }, true, true);

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Overview"
        description="Live platform counts from the database."
        actions={
          <select className="cs-input max-w-36" value={period} onChange={(event) => setPeriod(event.target.value)} aria-label="Reporting period">
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        }
      />
      <QueryPanel query={overview}>
        {(data) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Clients" value={data.clients_total} hint={`${data.clients_active} active`} />
              <StatCard label="New requests" value={data.new_requests_in_period} hint={`${label(data.period)} window`} />
              <StatCard label="Payments received" value={money(data.payments_received_in_period)} />
              <StatCard label="Outstanding invoices" value={money(data.outstanding_invoices)} />
            </div>
            <div className="mt-6 grid gap-5 lg:grid-cols-2">
              <section className="cs-panel p-5">
                <h2 className="font-display font-bold">Requests by status</h2>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {Object.entries(data.requests_by_status).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between rounded border border-line px-3 py-2 text-sm">
                      <span>{label(key)}</span><strong>{value}</strong>
                    </div>
                  ))}
                </div>
              </section>
              <section className="grid gap-5">
                <div className="cs-panel p-5">
                  <h2 className="font-display font-bold">Requests by service</h2>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {Object.entries(data.requests_by_service).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between rounded border border-line px-3 py-2 text-sm">
                        <span>{label(key)}</span><strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="cs-panel p-5">
                  <h2 className="font-display font-bold">SMS campaigns</h2>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {Object.entries(data.sms_by_status).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between rounded border border-line px-3 py-2 text-sm">
                        <span>{label(key)}</span><strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </div>
            <section className="cs-panel mt-6">
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="font-display font-bold">Recent requests</h2>
                <Link to="/admin/projects" className="text-sm font-semibold text-brand-600">All projects</Link>
              </div>
              <div className="p-2">
                <DataTable
                  rows={data.recent_requests}
                  emptyTitle="No requests yet"
                  emptyDescription="Client requests will appear here."
                  rowKey={(row) => row.id}
                  columns={[
                    { key: "id", header: "Reference", cell: (row) => <Link className="font-semibold text-brand-600" to={`/admin/projects/${row.id}`}>{row.public_id}</Link> },
                    { key: "title", header: "Title", cell: (row) => row.title },
                    { key: "service", header: "Service", cell: (row) => label(row.service_type) },
                    { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                    { key: "date", header: "Created", cell: (row) => dateText(row.created_at) },
                  ]}
                />
              </div>
            </section>
            {data.active_staff.length === 0 ? (
              <div className="mt-6"><EmptyState title="No active staff" description="Active team members will appear here." /></div>
            ) : (
              <section className="cs-panel mt-6 p-5">
                <h2 className="font-display font-bold">Active team</h2>
                <p className="mt-3 text-sm text-muted">{data.active_staff.map((member) => `${member.name} (${label(member.role)})`).join(" · ")}</p>
              </section>
            )}
          </>
        )}
      </QueryPanel>
    </>
  );
}
