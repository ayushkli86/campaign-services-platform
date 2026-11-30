import { useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Payment } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, PageHeader } from "../components/ui";

export default function PaymentHistory() {
  const payments = useApiQuery<Payment[]>(["client", "payments"], "/client/payments");
  return (
    <>
      <PageHeader eyebrow="Client portal" title="Payment history" description="Payments recorded against your invoices." />
      <div className="cs-panel">
        <QueryPanel query={payments} empty={<EmptyState title="No payments recorded" description="Payments will appear here after they are recorded by the team." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "id", header: "Reference", cell: (row) => <span className="font-semibold">{row.public_id}</span> },
                { key: "invoice", header: "Invoice ID", cell: (row) => `#${row.invoice_id}` },
                { key: "amount", header: "Amount", cell: (row) => money(row.amount) },
                { key: "method", header: "Method", cell: (row) => row.method },
                { key: "reference", header: "Reference", cell: (row) => row.reference || "—" },
                { key: "date", header: "Date", cell: (row) => dateText(row.created_at) },
              ]}
            />
          )}
        </QueryPanel>
      </div>
    </>
  );
}
