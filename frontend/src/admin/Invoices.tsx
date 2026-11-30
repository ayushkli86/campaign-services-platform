import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Invoice, Project } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

const invoiceSchema = z.object({
  request_id: z.number().int().min(1, "Select a request"),
  quotation_id: z.number().int().default(0),
  items: z.array(z.object({
    description: z.string().min(1).max(300),
    quantity: z.number().int().min(1),
    unit_price: z.number().int().min(0),
  })).min(1),
  discount: z.number().int().min(0).default(0),
  tax: z.number().int().min(0).default(0),
  issue_date: z.string().default(""),
  due_date: z.string().default(""),
});
type InvoiceValues = z.infer<typeof invoiceSchema>;

const paymentSchema = z.object({
  amount: z.number().int().min(1, "Amount must be positive"),
  method: z.string().min(1).max(40).default("manual"),
  reference: z.string().max(120).default(""),
  note: z.string().max(2000).default(""),
});
type PaymentValues = z.infer<typeof paymentSchema>;

export default function AdminInvoices() {
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const invoices = useApiQuery<Invoice[]>(["admin", "invoices"], "/admin/invoices");
  const projects = useApiQuery<Project[]>(["admin", "projects"], "/admin/projects");
  const form = useForm<InvoiceValues>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: { request_id: 0, quotation_id: 0, items: [{ description: "", quantity: 1, unit_price: 0 }], discount: 0, tax: 0, issue_date: "", due_date: "" },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "items" });
  const paymentForm = useForm<PaymentValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: { amount: 1, method: "manual", reference: "", note: "" },
  });
  const create = useApiMutation<Invoice, InvoiceValues>(
    (values) => api.post("/admin/invoices", {
      request_id: values.request_id,
      quotation_id: values.quotation_id || null,
      items: values.items,
      discount: values.discount,
      tax: values.tax,
      issue_date: values.issue_date || null,
      due_date: values.due_date || null,
    }),
    {
      invalidate: [["admin", "invoices"], ["client", "invoices"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Invoice issued to the client."); form.reset(); setShowForm(false); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const recordPayment = useApiMutation<{ id: number; status: string }, { invoice: Invoice; values: PaymentValues }>(
    ({ invoice, values }) => api.post(`/admin/invoices/${invoice.id}/payments`, { invoice_id: invoice.id, ...values }),
    {
      invalidate: [["admin", "invoices"], ["admin", "payments"], ["client", "invoices"], ["client", "payments"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Payment recorded."); setPaymentTarget(null); paymentForm.reset(); },
      onError: (error) => { toast.push(errorMessage(error), "error"); setPaymentTarget(null); },
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Invoices"
        description="Issue invoices and record payments against them."
        actions={<button className="cs-btn-primary" type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Close form" : "New invoice"}</button>}
      />
      {showForm && (
        <form className="cs-panel mb-5 space-y-4 p-6" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Request" error={form.formState.errors.request_id?.message}>
              <select className="cs-input" {...form.register("request_id", { valueAsNumber: true })}>
                <option value={0}>Choose a request</option>
                {projects.data?.map((project) => <option key={project.id} value={project.id}>{project.public_id} · {project.title}</option>)}
              </select>
            </Field>
            <Field label="Issue date"><input className="cs-input" type="date" {...form.register("issue_date")} /></Field>
            <Field label="Due date"><input className="cs-input" type="date" {...form.register("due_date")} /></Field>
            <Field label="Quotation ID (optional)"><input className="cs-input" type="number" min={0} {...form.register("quotation_id", { valueAsNumber: true })} /></Field>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold">Line items</h2>
              <button className="cs-btn-ghost" type="button" onClick={() => append({ description: "", quantity: 1, unit_price: 0 })}>Add item</button>
            </div>
            <div className="mt-3 grid gap-3">
              {fields.map((field, index) => (
                <div key={field.id} className="grid gap-3 rounded border border-line p-3 sm:grid-cols-[2fr_0.6fr_0.8fr_auto]">
                  <Field label="Description"><input className="cs-input" {...form.register(`items.${index}.description`)} /></Field>
                  <Field label="Quantity"><input className="cs-input" type="number" min={1} {...form.register(`items.${index}.quantity`, { valueAsNumber: true })} /></Field>
                  <Field label="Unit price"><input className="cs-input" type="number" min={0} {...form.register(`items.${index}.unit_price`, { valueAsNumber: true })} /></Field>
                  <button className="cs-btn-secondary self-end" type="button" onClick={() => remove(index)} disabled={fields.length === 1}>Remove</button>
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Discount"><input className="cs-input" type="number" min={0} {...form.register("discount", { valueAsNumber: true })} /></Field>
            <Field label="Tax"><input className="cs-input" type="number" min={0} {...form.register("tax", { valueAsNumber: true })} /></Field>
          </div>
          <button className="cs-btn-primary" type="submit" disabled={create.isPending}>Issue invoice</button>
        </form>
      )}
      <div className="cs-panel">
        <QueryPanel query={invoices} empty={<EmptyState title="No invoices yet" description="Issued invoices will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "id", header: "Invoice", cell: (row) => <span className="font-semibold">{row.public_id}</span> },
                { key: "request", header: "Request", cell: (row) => `#${row.request_id}` },
                { key: "client", header: "Client ID", cell: (row) => `#${row.client_id}` },
                { key: "total", header: "Total", cell: (row) => money(row.total, row.currency) },
                { key: "balance", header: "Balance", cell: (row) => money(row.balance, row.currency) },
                { key: "due", header: "Due", cell: (row) => dateText(row.due_date) },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                {
                  key: "actions",
                  header: "Actions",
                  cell: (row) => row.balance > 0 ? (
                    <button className="cs-btn-ghost" type="button" onClick={() => { setPaymentTarget(row); paymentForm.reset({ amount: row.balance, method: "manual", reference: "", note: "" }); }}>Record payment</button>
                  ) : "Paid",
                },
              ]}
            />
          )}
        </QueryPanel>
      </div>

      <ConfirmDialog
        open={paymentTarget !== null}
        title="Record this payment?"
        description={paymentTarget ? `${money(paymentTarget.balance, paymentTarget.currency)} remains outstanding on ${paymentTarget.public_id}. Check the amount and reference before recording.` : ""}
        confirmLabel="Record payment"
        onClose={() => setPaymentTarget(null)}
        onConfirm={() => {
          const values = paymentForm.getValues();
          const valid = paymentSchema.safeParse(values);
          if (!valid.success || !paymentTarget) { toast.push("Check the payment details.", "error"); return; }
          recordPayment.mutate({ invoice: paymentTarget, values: valid.data });
        }}
      >
        {paymentTarget && (
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
            <Field label="Amount" error={paymentForm.formState.errors.amount?.message}>
              <input className="cs-input" type="number" min={1} {...paymentForm.register("amount", { valueAsNumber: true })} />
            </Field>
            <Field label="Method"><input className="cs-input" {...paymentForm.register("method")} /></Field>
            <Field label="Reference"><input className="cs-input" {...paymentForm.register("reference")} /></Field>
            <Field label="Note"><input className="cs-input" {...paymentForm.register("note")} /></Field>
          </form>
        )}
      </ConfirmDialog>
    </>
  );
}
