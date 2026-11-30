import { useState } from "react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, money } from "../lib/format";
import type { Quotation } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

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

  return (
    <>
      <PageHeader eyebrow="Client portal" title="Quotations" description="Review, accept or reject itemised quotations issued for your requests." />
      <div className="cs-panel">
        <QueryPanel query={quotations} empty={<EmptyState title="No quotations yet" description="Quotations will appear here when the team issues one." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "id", header: "Quotation", cell: (row) => <span className="font-semibold">{row.public_id}</span> },
                { key: "request", header: "Request", cell: (row) => `#${row.request_id}` },
                { key: "total", header: "Total", cell: (row) => money(row.total, row.currency) },
                { key: "valid", header: "Valid until", cell: (row) => dateText(row.valid_until) },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                {
                  key: "actions",
                  header: "Actions",
                  cell: (row) => row.status === "sent" ? (
                    <div className="flex gap-2">
                      <button className="cs-btn-ghost" type="button" onClick={() => setTarget({ id: row.id, action: "accept" })}>Accept</button>
                      <button className="text-sm font-semibold text-danger hover:underline" type="button" onClick={() => setTarget({ id: row.id, action: "reject" })}>Reject</button>
                    </div>
                  ) : <span className="text-xs text-muted">{label(row.status)}</span>,
                },
              ]}
            />
          )}
        </QueryPanel>
      </div>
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
