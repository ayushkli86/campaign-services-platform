import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardList,
  FileText,
  FolderKanban,
  MessageSquare,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";
import { useApiQuery } from "../lib/query";
import { useAuth } from "../lib/auth";
import { dateText, label, money } from "../lib/format";
import type { AdminOverview } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import {
  DataTable,
  EmptyState,
  FilterBar,
  PageHeader,
  SectionCard,
  StatCard,
  StatusBadge,
} from "../components/ui";

const STATUS_ORDER = [
  "submitted",
  "queued",
  "under_review",
  "information_required",
  "working",
  "internal_review",
  "client_review",
  "revision_requested",
  "on_hold",
  "finished",
  "rejected",
  "cancelled",
];

function CountRow({ name, value, max, to }: { name: string; value: number; max: number; to: string }) {
  const reduceMotion = useReducedMotion();
  const width = max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0;
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm transition-all duration-150 hover:-translate-y-px hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-sm"
    >
      <span className="w-32 shrink-0 truncate font-medium group-hover:text-brand-700">{name}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50">
        <motion.span initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${width}%` }} transition={{ duration: reduceMotion ? 0 : 0.55, ease: "easeOut" }} className="block h-full rounded-full bg-brand-500" />
      </span>
      <strong className="w-8 shrink-0 text-right tabular-nums">{value}</strong>
    </Link>
  );
}

export default function AdminDashboard() {
  const [period, setPeriod] = useState("30d");
  const { user } = useAuth();
  const isStaff = user?.role === "staff";
  const canSeeFinance = user?.role === "admin" || user?.role === "super_admin";
  const canSeeReports = !isStaff;
  const overview = useApiQuery<AdminOverview>(["admin", "overview", period], "/admin/overview", { period }, true, true);

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Work"
        description={isStaff ? "Your assigned work and the next actions that unblock clients." : "What needs attention first — then the live pipeline and money."}
        actions={
          <>
            {canSeeReports && <Link className="cs-btn-secondary" to="/admin/reports">Reports</Link>}
            <Link className="cs-btn-primary" to="/admin/projects">
              Open projects
            </Link>
          </>
        }
      />
      <QueryPanel query={overview}>
        {(data) => {
          const status = (key: string) => data.requests_by_status[key] ?? 0;
          const attention = [
            { key: "submitted", labelText: "New, unreviewed", to: "/admin/projects", tone: "amber" },
            { key: "information_required", labelText: "Waiting on client", to: "/admin/projects", tone: "amber" },
            { key: "client_review", labelText: "Awaiting client review", to: "/admin/projects", tone: "blue" },
            { key: "revision_requested", labelText: "Revisions requested", to: "/admin/revisions", tone: "red" },
          ]
            .map((item) => ({ ...item, count: status(item.key) }))
            .filter((item) => item.count > 0);

          const statusRows = STATUS_ORDER.map((key) => ({ key, count: status(key) })).filter((row) => row.count > 0);
          const statusMax = Math.max(1, ...statusRows.map((row) => row.count));
          const serviceRows = Object.entries(data.requests_by_service)
            .filter(([, count]) => count > 0)
            .sort((a, b) => b[1] - a[1]);
          const serviceMax = Math.max(1, ...serviceRows.map(([, count]) => count));
          const smsTotal = Object.values(data.sms_by_status).reduce((sum, value) => sum + value, 0);

          return (
            <>
              <FilterBar
                actions={
                  <span className="text-xs text-muted">
                    Showing {label(data.period)} window · {data.from.slice(0, 10)} → {data.to.slice(0, 10)}
                  </span>
                }
              >
                <label className="grid gap-1">
                  <span className="cs-label">Period</span>
                  <select
                    className="cs-input max-w-40"
                    value={period}
                    onChange={(event) => setPeriod(event.target.value)}
                    aria-label="Reporting period"
                  >
                    <option value="7d">Last 7 days</option>
                    <option value="30d">Last 30 days</option>
                    <option value="90d">Last 90 days</option>
                  </select>
                </label>
              </FilterBar>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <StatCard label="Clients" value={data.clients_total} hint={`${data.clients_active} active`} />
                <StatCard label="New requests" value={data.new_requests_in_period} hint={`${label(data.period)} window`} />
                {canSeeFinance && <StatCard label="Payments received" value={money(data.payments_received_in_period)} hint="In selected period" />}
                {canSeeFinance && <StatCard label="Outstanding invoices" value={money(data.outstanding_invoices)} hint="Unpaid balance, all time" />}
              </div>

              <div className="mt-5 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-[1.4fr_0.9fr]">
                <SectionCard
                  title={
                    <span className="inline-flex items-center gap-2">
                      <BellRing size={16} className="text-brand-600" />
                      Needs attention
                    </span>
                  }
                  description="Prioritised by what is blocking progress for clients"
                  actions={
                    <Link className="text-sm font-semibold text-brand-600 hover:text-brand-700" to="/admin/queues">
                      All queues
                    </Link>
                  }
                >
                  {attention.length === 0 ? (
                    <div className="flex items-start gap-3 rounded border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm">
                      <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600" />
                      <p>
                        <strong>Nothing is blocked.</strong> New requests and client replies will show up here.
                      </p>
                    </div>
                  ) : (
                    <ul className="grid gap-2">
                      {attention.map((item) => (
                        <li key={item.key}>
                          <Link
                            to={item.to}
                            className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3.5 text-sm transition-all duration-150 hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-sm"
                          >
                            <span className="inline-flex items-center gap-2">
                              <AlertCircle
                                size={15}
                                className={
                                  item.tone === "red"
                                    ? "text-danger"
                                    : item.tone === "blue"
                                      ? "text-brand-600"
                                      : "text-amber-600"
                                }
                              />
                              {item.labelText}
                            </span>
                            <span className="inline-flex items-center gap-2">
                              <strong className="tabular-nums">{item.count}</strong>
                              <ArrowRight size={14} className="text-muted" />
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!isStaff && <div className="mt-5 grid gap-2.5 border-t border-line/80 pt-5 sm:grid-cols-2">
                    <Link className="cs-btn-secondary justify-center" to="/admin/quotations"><FileText size={15} /> Quotations</Link>
                    <Link className="cs-btn-secondary justify-center" to="/admin/invoices"><Receipt size={15} /> Invoices</Link>
                  </div>}
                </SectionCard>

                <SectionCard
                  title="Quick actions"
                  description="Jump straight to the common tasks"
                >
                  <div className="grid gap-2">
                    {[
                      { to: "/admin/clients", icon: Users, text: "Review clients" },
                      ...(!isStaff ? [{ to: "/admin/sms-queue", icon: MessageSquare, text: "SMS queue" }] : []),
                      { to: "/admin/projects", icon: FolderKanban, text: "All projects" },
                      { to: "/admin/deliverables", icon: ClipboardList, text: "Deliverables" },
                    ].map(({ to, icon: Icon, text }) => (
                      <Link
                        key={to}
                        to={to}
                        className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm transition-all duration-150 hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-sm"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Icon size={15} className="text-brand-600" />
                          {text}
                        </span>
                        <ArrowRight size={14} className="text-muted" />
                      </Link>
                    ))}
                  </div>
                  {canSeeFinance && <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3.5 text-xs leading-relaxed text-muted">
                    <Wallet size={14} className="mt-0.5 shrink-0 text-brand-600" />
                    <p>{money(data.outstanding_invoices)} is still unpaid across all invoices.</p>
                  </div>}
                </SectionCard>
              </div>

              <div className="mt-5 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-3">
                <SectionCard title="Requests by status" description="Live pipeline">
                  {statusRows.length === 0 ? (
                    <EmptyState title="No requests yet" description="New client requests will appear here." />
                  ) : (
                    <div className="grid gap-2">
                      {statusRows.map((row) => (
                        <CountRow
                          key={row.key}
                          name={label(row.key)}
                          value={row.count}
                          max={statusMax}
                          to="/admin/projects"
                        />
                      ))}
                    </div>
                  )}
                </SectionCard>

                <SectionCard title="Requests by service" description="All time">
                  {serviceRows.length === 0 ? (
                    <EmptyState title="No service data" description="Service counts appear once requests arrive." />
                  ) : (
                    <div className="grid gap-2">
                      {serviceRows.map(([key, count]) => (
                        <CountRow key={key} name={label(key)} value={count} max={serviceMax} to="/admin/projects" />
                      ))}
                    </div>
                  )}
                </SectionCard>

                {!isStaff && <SectionCard
                  title="SMS campaigns"
                  description={`${smsTotal} campaign${smsTotal === 1 ? "" : "s"} tracked`}
                  actions={
                    <Link className="text-sm font-semibold text-brand-600 hover:text-brand-700" to="/admin/sms-queue">
                      Open
                    </Link>
                  }
                >
                  <div className="grid gap-2">
                    {Object.entries(data.sms_by_status).map(([key, value]) => (
                      <div key={key} className="flex items-center justify-between rounded border border-line px-3 py-2 text-sm">
                        <span>{label(key)}</span>
                        <strong className="tabular-nums">{value}</strong>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted">
                    <AlertCircle size={13} className="mt-0.5 shrink-0 text-amber-600" />
                    Nothing is sent until an administrator approves a campaign.
                  </p>
                </SectionCard>}
              </div>

              <SectionCard
                className="mt-5"
                title="Recent requests"
                description="Newest first · open a request to assign, quote or update it"
                actions={
                  <Link className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700" to="/admin/projects">
                    All projects
                    <ArrowRight size={14} />
                  </Link>
                }
                padded={false}
              >
                <DataTable
                  rows={data.recent_requests}
                  emptyTitle="No requests yet"
                  emptyDescription="Client requests will appear here."
                  rowKey={(row) => row.id}
                  columns={[
                    {
                      key: "id",
                      header: "Reference",
                      cell: (row) => (
                        <Link className="font-semibold text-brand-600 hover:text-brand-700" to={`/admin/projects/${row.id}`}>
                          {row.public_id}
                        </Link>
                      ),
                    },
                    {
                      key: "title",
                      header: "Title",
                      cell: (row) => (
                        <Link className="font-medium hover:text-brand-700" to={`/admin/projects/${row.id}`}>
                          {row.title}
                        </Link>
                      ),
                    },
                    { key: "service", header: "Service", cell: (row) => label(row.service_type) },
                    { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                    { key: "date", header: "Created", cell: (row) => <span className="whitespace-nowrap text-muted">{dateText(row.created_at)}</span> },
                  ]}
                />
              </SectionCard>

              {!isStaff && <SectionCard
                className="mt-5"
                title="Active team"
                description="Recently active accounts"
                actions={<Link className="text-sm font-semibold text-brand-600 hover:text-brand-700" to="/admin/staff">Manage staff</Link>}
              >
                {data.active_staff.length === 0 ? (
                  <EmptyState title="No active staff" description="Active team members will appear here." />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {data.active_staff.map((member) => (
                      <span
                        key={member.id}
                        className="inline-flex items-center gap-2 rounded-full border border-line bg-slate-50 px-3 py-1.5 text-sm"
                      >
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                          {member.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="font-medium">{member.name}</span>
                        <span className="text-xs text-muted">{label(member.role)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </SectionCard>}
            </>
          );
        }}
      </QueryPanel>
    </>
  );
}
