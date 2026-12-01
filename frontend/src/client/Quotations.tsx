import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Clock, FileText, X } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, money } from "../lib/format";
import type { Quotation } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, PageHeader, SectionCard, StatCard, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

function isExpired(quote: Quotation) {
  return quote.status === "sent" && Boolean(quote.valid_until) && new Date(quote.valid_until as string).getTime() < Date.now();
}

export default function ClientQuotations() {
  const toast = useToast();
  const [target, setTarget] = useState<{ id: number; action: "accept" | "reject" } | null>(null);
  const quotations = useApiQuery<Quotation[]>(["client", "quotations"], "/client/quotations");
  const decide = useApiMutation<{ status: string }, { id: number; action: "accept" | "reject" }>(
    ({ id, action }) => api.post(`/client/quotations/${id}/${action}`),
    {
      invalidate: [["client", "quotations"], ["client", "projects"], ["client", "dashboard"], ["client", "invoices"]],
      onSuccess: (result) => {
        toast.push(`Quotation ${result.status}.`);
        setTarget(null);
      },
      onError: (error) => { toast.push(errorMessage(error), "error"); setTarget(null); },
    },
  );

  const rows = quotations.data ?? [];
  const pending = rows.filter((quote) => quote.status === "sent" && !isExpired(quote));
  const accepted = rows.filter((quote) => quote.status === "accepted");
  const currency = rows[0]?.currency ?? "NPR";
  const pendingValue = pending.reduce((total, quote) => total + Number(quote.total || 0), 0);

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Quotations"
        description="Review, accept or reject itemised quotations issued for your requests."
      />

      <QueryPanel
        query={quotations}
        empty={
          <div className="cs-panel">
            <EmptyState
              title="No quotations yet"
              description="Quotations will appear here when the team issues one."
            />
          </div>
        }
      >
        {() => (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Awaiting your decision"
                value={pending.length}
                hint={pending.length > 0 ? `${money(pendingValue, currency)} quoted` : "Nothing needs action"}
              />
              <StatCard label="Accepted" value={accepted.length} hint="Approved by you" />
              <StatCard label="All quotations" value={rows.length} hint="Full history" />
            </div>

            {pending.length > 0 && (
              <div className="mt-5 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                <Clock size={18} className="mt-0.5 shrink-0 text-amber-700" />
                <div className="text-sm">
                  <p className="font-semibold text-amber-900">
                    {pending.length} quotation{pending.length === 1 ? "" : "s"} waiting for you
                  </p>
                  <p className="mt-0.5 text-amber-800/80">
                    Accepting a quotation lets work begin. Check the amount and the valid-until date before deciding.
                  </p>
                </div>
              </div>
            )}

            <SectionCard
              className="mt-5"
              title="All quotations"
              description={`${rows.length} quotation${rows.length === 1 ? "" : "s"} on record`}
              padded={false}
            >
              <DataTable
                rows={rows}
                rowKey={(row) => row.id}
                columns={[
                  {
                    key: "id",
                    header: "Quotation",
                    cell: (row) => (
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <FileText size={14} className="text-muted" />
                        {row.public_id}
                      </span>
                    ),
                  },
                  {
                    key: "request",
                    header: "Request",
                    cell: (row) => (
                      <Link className="text-brand-600 hover:text-brand-700" to={`/client/projects/${row.request_id}`}>
                        #{row.request_id}
                      </Link>
                    ),
                  },
                  { key: "total", header: "Total", cell: (row) => <span className="font-semibold">{money(row.total, row.currency)}</span> },
                  {
                    key: "valid",
                    header: "Valid until",
                    cell: (row) => (
                      <span className={isExpired(row) ? "text-danger" : "text-muted"}>
                        {row.valid_until ? dateText(row.valid_until) : "—"}
                      </span>
                    ),
                  },
                  { key: "status", header: "Status", cell: (row) => <StatusBadge value={isExpired(row) ? "expired" : row.status} /> },
                  {
                    key: "actions",
                    header: "Actions",
                    cell: (row) =>
                      row.status === "sent" && !isExpired(row) ? (
                        <div className="flex flex-wrap gap-1">
                          <button
                            className="cs-btn-ghost"
                            type="button"
                            onClick={() => setTarget({ id: row.id, action: "accept" })}
                          >
                            <Check size={14} />
                            Accept
                          </button>
                          <button
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-semibold text-danger transition-colors hover:bg-red-50"
                            type="button"
                            onClick={() => setTarget({ id: row.id, action: "reject" })}
                          >
                            <X size={14} />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted">
                          {isExpired(row) ? "Past valid-until date" : label(row.status)}
                        </span>
                      ),
                  },
                ]}
              />
            </SectionCard>
          </>
        )}
      </QueryPanel>

      <ConfirmDialog
        open={target !== null}
        title={target?.action === "accept" ? "Accept this quotation?" : "Reject this quotation?"}
        description={target?.action === "accept"
          ? "Accepting approves the quoted amount and allows work to proceed."
          : "Rejecting returns the related request to the quoting stage."}
        confirmLabel={target?.action === "accept" ? "Accept quotation" : "Reject quotation"}
        tone={target?.action === "reject" ? "danger" : "primary"}
        busy={decide.isPending}
        onClose={() => setTarget(null)}
        onConfirm={() => { if (target) decide.mutate(target); }}
      />
    </>
  );
}
