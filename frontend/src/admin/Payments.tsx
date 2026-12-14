import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Payment } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, Field, PageHeader } from "../components/ui";
import { useToast } from "../components/Toast";

const schema = z.object({
  amount: z.number().int().min(1, "Amount must be positive"),
  reason: z.string().min(2, "Provide a reason").max(2000),
});
type Values = z.infer<typeof schema>;

export default function AdminPayments() {
  const toast = useToast();
  const [target, setTarget] = useState<Payment | null>(null);
  const payments = useApiQuery<Payment[]>(["admin", "payments"], "/admin/payments");
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { amount: 1, reason: "" } });
  const refund = useApiMutation<{ id: number; amount: number }, { id: number; values: Values }>(
    ({ id, values }) => api.post(`/admin/payments/${id}/refunds`, values),
    {
      invalidate: [["admin", "payments"], ["admin", "invoices"], ["client", "payments"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Refund recorded."); setTarget(null); form.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader eyebrow="Operations center" title="Payments" description="Recorded payments and refunds. Refunds adjust the linked invoice balance." />
      <div className="cs-panel overflow-hidden">
        <QueryPanel query={payments} empty={<EmptyState title="No payments recorded" description="Payments recorded against invoices will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              mobileTitleKey="id"
              mobileTitle={(row) => <div className="min-w-0"><p className="font-semibold text-ink">{row.public_id}</p><p className="mt-1 text-xs font-normal text-muted">Invoice #{row.invoice_id}</p></div>}
              columns={[
                { key: "id", header: "Reference", cell: (row) => <span className="font-semibold">{row.public_id}</span> },
                { key: "invoice", header: "Invoice ID", hideBelow: "md", cell: (row) => `#${row.invoice_id}` },
                { key: "amount", header: "Amount", cell: (row) => money(row.amount) },
                { key: "method", header: "Method", cell: (row) => row.method },
                { key: "reference", header: "Reference", hideBelow: "lg", cell: (row) => row.reference || "—" },
                { key: "date", header: "Date", hideBelow: "md", cell: (row) => dateText(row.created_at) },
                { key: "action", header: "Action", cell: (row) => <button className="cs-btn-ghost w-full justify-center text-danger sm:w-auto" type="button" onClick={() => { setTarget(row); form.reset({ amount: row.amount, reason: "" }); }}>Refund</button> },
              ]}
            />
          )}
        </QueryPanel>
      </div>
      <ConfirmDialog
        open={target !== null}
        title="Record a refund?"
        description={target ? `Up to ${money(target.amount)} can be refunded against ${target.public_id}. This adjusts invoice balances and cannot be undone here.` : ""}
        confirmLabel="Record refund"
        tone="danger"
        busy={refund.isPending}
        onClose={() => setTarget(null)}
        onConfirm={() => {
          const values = form.getValues();
          const valid = schema.safeParse(values);
          if (!valid.success || !target) { toast.push("Check the refund details.", "error"); return; }
          refund.mutate({ id: target.id, values: valid.data });
        }}
      >
        {target && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Refund amount" error={form.formState.errors.amount?.message}>
              <input className="cs-input" type="number" min={1} max={target.amount} {...form.register("amount", { valueAsNumber: true })} />
            </Field>
            <Field label="Reason" error={form.formState.errors.reason?.message}>
              <input className="cs-input" {...form.register("reason")} />
            </Field>
          </div>
        )}
      </ConfirmDialog>
    </>
  );
}