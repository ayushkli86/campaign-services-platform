import { Link, useParams } from "react-router-dom";
import { useMemo } from "react";
import { ArrowLeft, CalendarDays, FileText, Receipt, Wallet } from "lucide-react";
import { useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Invoice } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import AppleActivityCard, { type ActivityData } from "../components/kokonutui/apple-activity-card";
import MetricCard, { type MetricPoint } from "../components/kokonutui/metric-card";
import { DataTable, EmptyState, isOverdue, OverdueBadge, PageHeader, SectionCard, StatusBadge } from "../components/ui";

export default function ClientInvoices() {
  const invoices = useApiQuery<Invoice[]>(["client", "invoices"], "/client/invoices");
  const rows = invoices.data ?? [];
  const currency = rows[0]?.currency ?? "NPR";
  const billed = rows.reduce((total, row) => total + Number(row.total || 0), 0);
  const paid = rows.reduce((total, row) => total + Number(row.amount_paid || 0), 0);
  const outstanding = rows.reduce((total, row) => total + Number(row.balance || 0), 0);
  const invoicePeriod = useMemo(() => {
    const today = new Date();
    const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const issueDates = rows.map((row) => row.issue_date?.slice(0, 10)).filter((date): date is string => Boolean(date));
    const earliest = issueDates.length ? Math.min(...issueDates.map((date) => Date.parse(`${date}T00:00:00Z`))) : end.getTime();
    const days = Math.max(7, Math.floor((end.getTime() - earliest) / 86_400_000) + 1);
    const daily = new Map<string, [number, number]>();
    rows.forEach((row) => {
      const date = row.issue_date?.slice(0, 10);
      if (!date) return;
      const parts = daily.get(date) ?? [0, 0];
      parts[0] += Number(row.amount_paid || 0);
      parts[1] += Math.max(0, Number(row.balance || 0));
      daily.set(date, parts);
    });
    const data: MetricPoint[] = Array.from({ length: days * 2 }, (_, index) => {
      const date = new Date(end.getTime() - (days * 2 - index - 1) * 86_400_000).toISOString().slice(0, 10);
      return { date, parts: daily.get(date) ?? [0, 0] };
    });
    return { days, data };
  }, [rows]);
  const invoiceActivities: ActivityData[] = [
    { label: "PAID", color: "#059669", colorEnd: "#34D399", size: 208, current: rows.filter((row) => Number(row.balance) <= 0).length, target: rows.length, unit: "INV" },
    { label: "OPEN", color: "#D97706", colorEnd: "#FBBF24", size: 164, current: rows.filter((row) => Number(row.balance) > 0).length, target: rows.length, unit: "INV" },
    { label: "OVERDUE", color: "#E11D48", colorEnd: "#FB7185", size: 120, current: rows.filter((row) => isOverdue(row.due_date)).length, target: rows.length, unit: "INV" },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Invoices"
        description="Issued invoices, payments recorded and remaining balances."
      />
      <QueryPanel
        query={invoices}
        empty={
          <div className="cs-panel">
            <EmptyState
              title="No invoices yet"
              description="Invoices will appear here when they are issued."
            />
          </div>
        }
      >
        {() => (
          <>
            <div className="grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
              <MetricCard
                label="Invoice value"
                segments={["Paid", "Outstanding"]}
                data={invoicePeriod.data}
                periods={[invoicePeriod.days]}
                defaultPeriod={invoicePeriod.days}
                format="currency"
                currency={currency}
                events={[]}
                className="max-w-none rounded-2xl border-line p-5 shadow-panel"
              />
              <AppleActivityCard
                title="Invoice status"
                activities={invoiceActivities}
                className="max-w-none rounded-2xl border border-line bg-white p-5 shadow-panel"
              />
            </div>
            <div className="mt-4 grid gap-3 rounded-2xl border border-line bg-white p-4 shadow-panel sm:grid-cols-3">
              <div><p className="text-xs text-muted">Total billed</p><p className="mt-1 font-display text-lg font-bold tabular-nums">{money(billed, currency)}</p></div>
              <div><p className="text-xs text-muted">Paid to date</p><p className="mt-1 font-display text-lg font-bold tabular-nums text-emerald-700">{money(paid, currency)}</p></div>
              <div><p className="text-xs text-muted">Outstanding</p><p className={`mt-1 font-display text-lg font-bold tabular-nums ${outstanding > 0 ? "text-danger" : "text-ink"}`}>{money(outstanding, currency)}</p></div>
            </div>

            <SectionCard className="mt-5" title="All invoices" description="Select an invoice to see the itemised breakdown" padded={false}>
                <DataTable
                rows={rows}
                rowKey={(row) => row.id}
                mobileTitleKey="id"
                mobileTitle={(row) => <div className="min-w-0"><p className="font-semibold text-ink">{row.public_id}</p><p className="mt-1 text-xs font-normal text-muted">{money(row.total, row.currency)} · {row.status}</p></div>}
                columns={[
                  {
                    key: "id",
                    header: "Invoice",
                    cell: (row) => (
                      <Link className="inline-flex items-center gap-2 font-semibold text-brand-600 hover:text-brand-700" to={`/client/invoices/${row.id}`}>
                        <Receipt size={14} />
                        {row.public_id}
                      </Link>
                    ),
                  },
                  {
                    key: "request",
                    header: "Request",
                    hideBelow: "md",
                    cell: (row) => (
                      <Link className="text-muted hover:text-ink" to={`/client/projects/${row.request_id}`}>
                        #{row.request_id}
                      </Link>
                    ),
                  },
                  { key: "issued", header: "Issued", hideBelow: "sm", cell: (row) => <span className="whitespace-nowrap text-muted">{dateText(row.issue_date)}</span> },
                  { key: "total", header: "Total", cell: (row) => <span className="font-semibold">{money(row.total, row.currency)}</span> },
                  {
                    key: "balance",
                    header: "Balance",
                    cell: (row) => (
                      <span className={Number(row.balance) > 0 ? "font-semibold text-danger" : "text-muted"}>
                        {money(row.balance, row.currency)}
                      </span>
                    ),
                  },
                  { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                ]}
              />
            </SectionCard>
          </>
        )}
      </QueryPanel>
    </>
  );
}

export function ClientInvoiceDetail() {
  const { id: idParam = "" } = useParams();
  const id = Number(idParam);
  const invoice = useApiQuery<Invoice>(["client", "invoice", id], `/client/invoices/${id}`, undefined, Number.isFinite(id));

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Invoice detail"
        actions={
          <Link className="cs-btn-secondary" to="/client/invoices">
            <ArrowLeft size={15} />
            Back to invoices
          </Link>
        }
      />
      <QueryPanel query={invoice}>
        {(data) => (
          <div className="grid max-w-4xl gap-5">
            <section className="cs-panel overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line bg-slate-50/60 px-6 py-5">
                <div>
                  <p className="cs-eyebrow mb-1">Invoice</p>
                  <h2 className="font-display text-2xl font-bold">{data.public_id}</h2>
                  <p className="mt-1 text-sm text-muted">
                    Request{" "}
                    <Link className="font-medium text-brand-600 hover:text-brand-700" to={`/client/projects/${data.request_id}`}>
                      #{data.request_id}
                    </Link>
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge value={data.status} />
                  <p className={Number(data.balance) > 0 ? "font-display text-xl font-bold text-danger" : "font-display text-xl font-bold text-brand-700"}>
                    {Number(data.balance) > 0 ? `${money(data.balance, data.currency)} due` : "Paid in full"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-x-8 gap-y-3 border-b border-line px-6 py-4 text-sm">
                <div className="inline-flex items-center gap-2 text-muted">
                  <CalendarDays size={15} />
                  <span>Issued</span>
                  <span className="font-medium text-ink">{dateText(data.issue_date)}</span>
                </div>
                {data.due_date && (
                  <div className="inline-flex items-center gap-2 text-muted">
                    <CalendarDays size={15} />
                    <span>Due</span>
                    <span className="font-medium text-ink">{dateText(data.due_date)}</span>
                  </div>
                )}
                <div className="inline-flex items-center gap-2 text-muted">
                  <Wallet size={15} />
                  <span>Paid</span>
                  <span className="font-medium text-ink">{money(data.amount_paid, data.currency)}</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="cs-table">
                  <thead>
                    <tr>
                      <th className="cs-th">Description</th>
                      <th className="cs-th text-right">Qty</th>
                      <th className="cs-th text-right">Unit price</th>
                      <th className="cs-th text-right">Line total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item, index) => (
                      <tr key={index}>
                        <td className="cs-td">{item.description}</td>
                        <td className="cs-td text-right text-muted">{item.quantity}</td>
                        <td className="cs-td text-right text-muted">{money(item.unit_price, data.currency)}</td>
                        <td className="cs-td text-right font-medium">
                          {money(item.line_total || item.quantity * item.unit_price, data.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end border-t border-line px-6 py-5">
                <dl className="w-full max-w-xs space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted">Subtotal</dt>
                    <dd>{money(data.subtotal, data.currency)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Discount</dt>
                    <dd>{money(data.discount, data.currency)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Tax</dt>
                    <dd>{money(data.tax, data.currency)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-line pt-2 font-display text-base font-bold">
                    <dt>Total</dt>
                    <dd>{money(data.total, data.currency)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted">Paid</dt>
                    <dd>{money(data.amount_paid, data.currency)}</dd>
                  </div>
                  <div className={`flex justify-between border-t border-line pt-2 font-semibold ${Number(data.balance) > 0 ? "text-danger" : "text-brand-700"}`}>
                    <dt>Balance</dt>
                    <dd>{money(data.balance, data.currency)}</dd>
                  </div>
                </dl>
              </div>
            </section>

            <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
              <FileText size={15} />
              <p>Payments are recorded by the team once received. Contact support if a payment is missing.</p>
              <Link className="font-semibold text-brand-600 hover:text-brand-700" to="/client/support">
                Contact support →
              </Link>
            </div>
          </div>
        )}
      </QueryPanel>
    </>
  );
}
