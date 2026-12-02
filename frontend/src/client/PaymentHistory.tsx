import { Link } from "react-router-dom";
import { CreditCard, Receipt, RotateCcw } from "lucide-react";
import { useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Payment } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, PageHeader, SectionCard, StatCard } from "../components/ui";

export default function PaymentHistory() {
  const payments = useApiQuery<Payment[]>(["client", "payments"], "/client/payments");
  const rows = payments.data ?? [];
  const received = rows
    .filter((row) => (row.type ?? "payment") === "payment")
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const refunded = rows
    .filter((row) => row.type === "refund")
    .reduce((sum, row) => sum + Math.abs(Number(row.amount || 0)), 0);
  const net = received - refunded;
  const last = rows.length > 0 ? rows[0].created_at : null;

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Payment history"
        description="Payments received and refunds issued against your invoices."
      />
      <QueryPanel
        query={payments}
        empty={
          <div className="cs-panel">
            <EmptyState
              title="No payments recorded"
              description="Payments and refunds will appear here after the team records them."
            />
          </div>
        }
      >
        {() => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Net paid" value={money(net)} hint="Payments minus refunds" />
              <StatCard label="Payments received" value={money(received)} hint="Recorded against your invoices" />
              <StatCard label="Refunded" value={money(refunded)} hint={refunded > 0 ? "Returned to you" : "No refunds issued"} />
              <StatCard label="Most recent" value={last ? dateText(last) : "—"} hint="Latest transaction" />
            </div>

            <SectionCard
              className="mt-5"
              title="Transactions"
              description="Newest first · refunds are shown as negative amounts"
              padded={false}
            >
              <DataTable
                rows={rows}
                rowKey={(row) => `${row.type ?? "payment"}-${row.id}`}
                columns={[
                  {
                    key: "id",
                    header: "Reference",
                    cell: (row) => {
                      const refund = row.type === "refund";
                      return (
                        <span className="inline-flex items-center gap-2 font-semibold">
                          {refund ? (
                            <RotateCcw size={14} className="text-danger" />
                          ) : (
                            <CreditCard size={14} className="text-muted" />
                          )}
                          {row.public_id}
                        </span>
                      );
                    },
                  },
                  {
                    key: "type",
                    header: "Type",
                    cell: (row) =>
                      row.type === "refund" ? (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-danger ring-1 ring-red-100">
                          Refund
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-100">
                          Payment
                        </span>
                      ),
                  },
                  {
                    key: "invoice",
                    header: "Invoice",
                    cell: (row) => (
                      <Link className="text-brand-600 hover:text-brand-700" to={`/client/invoices/${row.invoice_id}`}>
                        <span className="inline-flex items-center gap-1.5">
                          <Receipt size={13} />
                          #{row.invoice_id}
                        </span>
                      </Link>
                    ),
                  },
                  {
                    key: "amount",
                    header: "Amount",
                    cell: (row) => (
                      <span className={`font-semibold ${row.type === "refund" ? "text-danger" : ""}`}>
                        {money(row.amount)}
                      </span>
                    ),
                  },
                  { key: "method", header: "Method", hideBelow: "md", cell: (row) => <span className="capitalize text-muted">{row.method || "—"}</span> },
                  { key: "reference", header: "Note / reference", cell: (row) => <span className="text-muted">{row.reference || "—"}</span> },
                  { key: "date", header: "Date", hideBelow: "md", cell: (row) => <span className="whitespace-nowrap text-muted">{dateText(row.created_at)}</span> },
                ]}
              />
            </SectionCard>
          </>
        )}
      </QueryPanel>
    </>
  );
}
