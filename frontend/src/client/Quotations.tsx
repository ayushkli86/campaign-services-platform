import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Clock, FileText, X } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, money } from "../lib/format";
import type { Quotation } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import AppleActivityCard, { type ActivityData } from "../components/kokonutui/apple-activity-card";
import GradientButton from "../components/kokonutui/gradient-button";
import { ConfirmDialog, DataTable, EmptyState, PageHeader, SectionCard, StatusBadge } from "../components/ui";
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
  const rejected = rows.filter((quote) => quote.status === "rejected");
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
            <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(180px,0.55fr)]">
              <AppleActivityCard
                title="Quotation status"
                titleAs="h3"
                activities={[
                  { label: "AWAITING DECISION", color: "#D97706", colorEnd: "#FBBF24", size: 196, current: pending.length, target: rows.length, unit: "QUOTES" },
                  { label: "ACCEPTED", color: "#059669", colorEnd: "#34D399", size: 152, current: accepted.length, target: rows.length, unit: "QUOTES" },
                  { label: "REJECTED", color: "#E11D48", colorEnd: "#FB7185", size: 108, current: rejected.length, target: rows.length, unit: "QUOTES" },
                ] as ActivityData[]}
                className="max-w-none rounded-2xl border border-line bg-white p-5 shadow-panel"
              />
              <div className="flex flex-col justify-center rounded-2xl border border-line bg-white p-5 shadow-panel">
                <p className="text-xs text-muted">Awaiting decision value</p>
                <p className="mt-2 font-display text-2xl font-bold tabular-nums">{money(pendingValue, currency)}</p>
                <p className="mt-1 text-xs text-muted">{pending.length} quotation{pending.length === 1 ? "" : "s"} waiting for your response</p>
                <div className="mt-4 border-t border-line pt-3 text-xs text-muted">{rows.length} quotation{rows.length === 1 ? "" : "s"} in your history</div>
              </div>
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
                mobileTitleKey="id"
                mobileTitle={(row) => <div className="min-w-0"><p className="font-semibold text-ink">{row.public_id}</p><p className="mt-1 text-xs font-normal text-muted">{money(row.total, row.currency)} · {isExpired(row) ? "Expired" : label(row.status)}</p></div>}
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
                        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:gap-1">
                          <GradientButton className="h-10 w-full rounded-lg px-3 text-xs sm:h-9 sm:w-auto" type="button" onClick={() => setTarget({ id: row.id, action: "accept" })} icon={<Check size={14} />}>
                            Accept
                          </GradientButton>
                          <GradientButton className="h-10 w-full rounded-lg px-3 text-xs sm:h-9 sm:w-auto" type="button" variant="orange" onClick={() => setTarget({ id: row.id, action: "reject" })} icon={<X size={14} />}>
                            Reject
                          </GradientButton>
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
