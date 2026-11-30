import { Link, useParams } from "react-router-dom";
import { useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Invoice } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, PageHeader, StatusBadge } from "../components/ui";

export default function ClientInvoices() {
  const invoices = useApiQuery<Invoice[]>(["client", "invoices"], "/client/invoices");
  return (
    <>
      <PageHeader eyebrow="Client portal" title="Invoices" description="Issued invoices, payments recorded and remaining balances." />
      <div className="cs-panel">
        <QueryPanel query={invoices} empty={<EmptyState title="No invoices yet" description="Invoices will appear here when issued." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "id", header: "Invoice", cell: (row) => <Link className="font-semibold text-brand-600" to={`/client/invoices/${row.id}`}>{row.public_id}</Link> },
                { key: "request", header: "Request", cell: (row) => `#${row.request_id}` },
                { key: "issued", header: "Issued", cell: (row) => dateText(row.issue_date) },
                { key: "total", header: "Total", cell: (row) => money(row.total, row.currency) },
                { key: "paid", header: "Paid", cell: (row) => money(row.amount_paid, row.currency) },
                { key: "balance", header: "Balance", cell: (row) => money(row.balance, row.currency) },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
              ]}
            />
          )}
        </QueryPanel>
      </div>
    </>
  );
}

export function ClientInvoiceDetail() {
  const { id: idParam = "" } = useParams();
  const id = Number(idParam);
  const invoice = useApiQuery<Invoice>(["client", "invoice", id], `/client/invoices/${id}`, undefined, Number.isFinite(id));
  return (
    <>
      <PageHeader eyebrow="Client portal" title="Invoice detail" actions={<Link className="cs-btn-secondary" to="/client/invoices">Back to invoices</Link>} />
      <QueryPanel query={invoice}>
        {(data) => (
          <div className="cs-panel max-w-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold">{data.public_id}</h2>
                <p className="text-sm text-muted">Request #{data.request_id}</p>
              </div>
              <StatusBadge value={data.status} />
            </div>
            <div className="mt-6 overflow-x-auto">
              <table className="cs-table">
                <thead><tr><th className="cs-th">Description</th><th className="cs-th">Qty</th><th className="cs-th">Unit price</th><th className="cs-th">Line total</th></tr></thead>
                <tbody>
                  {data.items.map((item, index) => (
                    <tr key={index}>
                      <td className="cs-td">{item.description}</td>
                      <td className="cs-td">{item.quantity}</td>
                      <td className="cs-td">{money(item.unit_price, data.currency)}</td>
                      <td className="cs-td">{money(item.line_total || item.quantity * item.unit_price, data.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-6 grid gap-2 border-t border-line pt-4 text-sm sm:max-w-xs">
              <div className="flex justify-between"><span className="text-muted">Subtotal</span><span>{money(data.subtotal, data.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Discount</span><span>{money(data.discount, data.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Tax</span><span>{money(data.tax, data.currency)}</span></div>
              <div className="flex justify-between font-bold"><span>Total</span><span>{money(data.total, data.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Paid</span><span>{money(data.amount_paid, data.currency)}</span></div>
              <div className="flex justify-between"><span className="text-muted">Balance</span><span>{money(data.balance, data.currency)}</span></div>
            </div>
          </div>
        )}
      </QueryPanel>
    </>
  );
}
