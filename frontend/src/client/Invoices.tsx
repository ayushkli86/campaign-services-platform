import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, FileText, Receipt, Wallet } from "lucide-react";
import { useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Invoice } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, isOverdue, OverdueBadge, PageHeader, SectionCard, StatCard, StatusBadge } from "../components/ui";

export default function ClientInvoices() {
  const invoices = useApiQuery<Invoice[]>(["client", "invoices"], "/client/invoices");
  const rows = invoices.data ?? [];
  const currency = rows[0]?.currency ?? "NPR";
  const billed = rows.reduce((total, row) => total + Number(row.total || 0), 0);
  const paid = rows.reduce((total, row) => total + Number(row.amount_paid || 0), 0);
  const outstanding = rows.reduce((total, row) => total + Number(row.balance || 0), 0);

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
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Total billed" value={money(billed, currency)} hint={`${rows.length} invoice${rows.length === 1 ? "" : "s"}`} />
              <StatCard label="Paid to date" value={money(paid, currency)} hint="Recorded payments" />
              <StatCard
                label="Outstanding"
                value={<span className={outstanding > 0 ? "text-danger" : ""}>{money(outstanding, currency)}</span>}
                hint={outstanding > 0 ? "Balance remaining" : "Nothing due"}
              />
            </div>

            <SectionCard className="mt-5" title="All invoices" description="Select an invoice to see the itemised breakdown" padded={false}>
                <DataTable
                rows={rows}
                rowKey={(row) => row.id}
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
