import { useState } from "react";
import { Mail, Send } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, money } from "../lib/format";
import type { Invoice, Project, Quotation } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { ConfirmDialog, DataTable, EmptyState, Field, isOverdue, OverdueBadge, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import { useAuth } from "../lib/auth";

const invoiceSchema = z.object({
  request_id: z.number().int().min(1, "Select a request"),
  quotation_id: z.number().int().default(0),
  items: z.array(z.object({
    description: z.string().trim().min(1).max(300),
    quantity: z.number().int().min(1).max(100000),
    unit_price: z.number().int().min(0).max(2_000_000_000),
  })).min(1).max(100),
  discount: z.number().int().min(0).max(2_000_000_000).default(0),
  tax: z.number().int().min(0).max(2_000_000_000).default(0),
  issue_date: z.string().refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), "Use YYYY-MM-DD"),
  due_date: z.string().refine((value) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value), "Use YYYY-MM-DD"),
}).superRefine((values, context) => {
  const subtotal = values.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  if (values.discount > subtotal) {
    context.addIssue({ code: "custom", path: ["discount"], message: "Discount cannot exceed the subtotal" });
  }
  if (subtotal - values.discount + values.tax > 2_000_000_000) {
    context.addIssue({ code: "custom", path: ["tax"], message: "Invoice total exceeds the supported limit" });
  }
});
type InvoiceValues = z.infer<typeof invoiceSchema>;

const paymentSchema = z.object({
  amount: z.number().int().min(1, "Amount must be positive").max(2_000_000_000),
  method: z.string().min(1).max(40).default("manual"),
  reference: z.string().max(120).default(""),
  note: z.string().max(2000).default(""),
});
type PaymentValues = z.infer<typeof paymentSchema>;

export default function AdminInvoices() {
  const toast = useToast();
  const { user } = useAuth();
  const [showForm, setShowForm] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const [emailTarget, setEmailTarget] = useState<Invoice | null>(null);
  const [emailNote, setEmailNote] = useState("");
  const invoices = useApiQuery<Invoice[]>(["admin", "invoices"], "/admin/invoices");
  const projects = useApiQuery<Project[]>(["admin", "projects"], "/admin/projects");
  const quotations = useApiQuery<Quotation[]>(["admin", "quotations"], "/admin/quotations");
  const form = useForm<z.input<typeof invoiceSchema>, unknown, z.output<typeof invoiceSchema>>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: { request_id: 0, quotation_id: 0, items: [{ description: "", quantity: 1, unit_price: 0 }], discount: 0, tax: 0, issue_date: "", due_date: "" },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "items" });
  const paymentForm = useForm<z.input<typeof paymentSchema>, unknown, z.output<typeof paymentSchema>>({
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
  const sendInvoiceEmail = useApiMutation<{ sent: boolean; recipient: string }, { invoice: Invoice; note: string }>(
    ({ invoice, note }) => api.post(`/admin/invoices/${invoice.id}/email`, { note }),
    {
      onSuccess: (result) => {
        toast.push(`Invoice email sent to ${result.recipient}.`);
        setEmailTarget(null);
        setEmailNote("");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const canSendEmail = user?.role === "admin" || user?.role === "super_admin";
  const recordPayment = useApiMutation<{ id: number; status: string }, { invoice: Invoice; values: PaymentValues }>(
    ({ invoice, values }) => api.post(`/admin/invoices/${invoice.id}/payments`, { invoice_id: invoice.id, ...values }),
    {
      invalidate: [["admin", "invoices"], ["admin", "payments"], ["client", "invoices"], ["client", "payments"], ["admin", "overview"]],
      onSuccess: () => { toast.push("Payment recorded."); setPaymentTarget(null); paymentForm.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Invoices"
        description="Issue invoices and record payments against them."
        actions={<div className="flex flex-wrap items-center gap-2">{canSendEmail && <button className="cs-btn-secondary inline-flex items-center gap-2" type="button" disabled={!invoices.data?.length} onClick={() => { const next = invoices.data?.find((invoice) => invoice.balance > 0) ?? invoices.data?.[0]; if (next) { setEmailTarget(next); setEmailNote(""); } }}><Mail size={16} /> Send Email</button>}<button className="cs-btn-primary" type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Close form" : "New invoice"}</button></div>}
      />
      {showForm && (
        <form className="cs-panel mb-5 space-y-5 p-5 sm:p-6" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Request" error={form.formState.errors.request_id?.message}>
              <select className="cs-input" {...form.register("request_id", { valueAsNumber: true })}>
                <option value={0}>Choose a request</option>
                {projects.data?.map((project) => <option key={project.id} value={project.id}>{project.public_id} · {project.title}</option>)}
              </select>
            </Field>
            <Field label="Issue date"><input className="cs-input" type="date" {...form.register("issue_date")} /></Field>
            <Field label="Due date"><input className="cs-input" type="date" {...form.register("due_date")} /></Field>
            <Field label="Accepted quotation (optional)" hint="Choose an accepted quotation to copy its request and line items. Leave blank for a manual invoice.">
              <select
                className="cs-input"
                {...form.register("quotation_id", {
                  valueAsNumber: true,
                  onChange: (event) => {
                    const selectedId = Number(event.target.value);
                    const quotation = quotations.data?.find((item) => item.id === selectedId && item.status === "accepted");
                    if (!quotation) return;
                    form.setValue("request_id", quotation.request_id, { shouldValidate: true });
                    form.setValue("items", quotation.items.map(({ description, quantity, unit_price }) => ({ description, quantity, unit_price })), { shouldValidate: true });
                    form.setValue("discount", quotation.discount, { shouldValidate: true });
                    form.setValue("tax", quotation.tax, { shouldValidate: true });
                  },
                })}
              >
                <option value={0}>Manual invoice — no quotation</option>
                {quotations.data?.filter((item) => item.status === "accepted").map((item) => (
                  <option key={item.id} value={item.id}>{item.public_id} · Request #{item.request_id} · {money(item.total, item.currency)}</option>
                ))}
              </select>
            </Field>
          </div>
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold">Line items</h2>
              <button className="cs-btn-ghost" type="button" onClick={() => append({ description: "", quantity: 1, unit_price: 0 })}>Add item</button>
            </div>
            <div className="mt-3 grid gap-3">
              {fields.map((field, index) => (
                <div key={field.id} className="grid gap-3 rounded-xl border border-line bg-slate-50/50 p-4 sm:grid-cols-[2fr_0.6fr_0.8fr_auto]">
                  <Field label="Description" error={form.formState.errors.items?.[index]?.description?.message}><input className="cs-input" {...form.register(`items.${index}.description`)} /></Field>
                  <Field label="Quantity" error={form.formState.errors.items?.[index]?.quantity?.message}><input className="cs-input" type="number" min={1} max={100000} {...form.register(`items.${index}.quantity`, { valueAsNumber: true })} /></Field>
                  <Field label="Unit price" error={form.formState.errors.items?.[index]?.unit_price?.message}><input className="cs-input" type="number" min={0} max={2_000_000_000} {...form.register(`items.${index}.unit_price`, { valueAsNumber: true })} /></Field>
                  <button className="cs-btn-secondary self-end" type="button" onClick={() => remove(index)} disabled={fields.length === 1}>Remove</button>
                </div>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Discount" error={form.formState.errors.discount?.message}><input className="cs-input" type="number" min={0} max={2_000_000_000} {...form.register("discount", { valueAsNumber: true })} /></Field>
            <Field label="Tax" error={form.formState.errors.tax?.message}><input className="cs-input" type="number" min={0} max={2_000_000_000} {...form.register("tax", { valueAsNumber: true })} /></Field>
          </div>
          <button className="cs-btn-primary" type="submit" disabled={create.isPending}>Issue invoice</button>
        </form>
      )}
      <div className="cs-panel">
        <QueryPanel query={invoices} empty={<EmptyState title="No invoices yet" description="Issued invoices will appear here." />}>
          {(rows) => (
            <>
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              mobileTitleKey="id"
              mobileTitle={(row) => <div className="min-w-0"><p className="font-semibold text-ink">{row.public_id}</p><p className="mt-1 break-words text-xs font-normal text-muted">{row.client_name || `Client #${row.client_id}`}</p></div>}
              columns={[
                { key: "id", header: "Invoice", cell: (row) => <span className="font-semibold">{row.public_id}</span> },
                { key: "request", header: "Request", hideBelow: "md", cell: (row) => `#${row.request_id}` },
                { key: "client", header: "Client", cell: (row) => row.client_name || `Client #${row.client_id}` },
                { key: "total", header: "Total", cell: (row) => money(row.total, row.currency) },
                { key: "balance", header: "Balance", hideBelow: "md", cell: (row) => money(row.balance, row.currency) },
                { key: "due", header: "Due", hideBelow: "lg", cell: (row) => (
                  <span className={isOverdue(row.due_date) && Number(row.balance) > 0 ? "cs-overdue" : "text-muted"}>
                    <span className="block">{dateText(row.due_date)}</span>
                    {Number(row.balance) > 0 && <OverdueBadge dueAt={row.due_date} />}
                  </span>
                ) },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                {
                  key: "actions",
                  header: "Actions",
                  cell: (row) => <div className="grid w-full gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">{canSendEmail && <button className="cs-btn-ghost inline-flex w-full items-center justify-start gap-1.5 sm:w-auto" type="button" onClick={() => { setEmailTarget(row); setEmailNote(""); }}><Mail size={14} /> Email</button>}{row.balance > 0 ? <button className="cs-btn-ghost w-full sm:w-auto" type="button" onClick={() => { setPaymentTarget(row); paymentForm.reset({ amount: row.balance, method: "manual", reference: "", note: "" }); }}>Record payment</button> : <span className="text-muted">Paid</span>}</div>,
                },
              ]}
            />
            </>
          )}
        </QueryPanel>
      </div>

      {emailTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !sendInvoiceEmail.isPending) setEmailTarget(null); }}>
          <section className="w-full max-w-xl rounded-2xl border border-line bg-white p-5 shadow-2xl sm:p-6" role="dialog" aria-modal="true" aria-labelledby="invoice-email-title">
            <div className="flex items-start justify-between gap-4">
              <div><div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Mail size={19} /></div><h2 id="invoice-email-title" className="font-display text-xl font-bold">Send invoice email</h2><p className="mt-1 text-sm text-muted">A branded Communication Portal email with a secure invoice link and payment instructions.</p></div>
              <button className="cs-btn-ghost" type="button" onClick={() => setEmailTarget(null)} disabled={sendInvoiceEmail.isPending} aria-label="Close email dialog">Close</button>
            </div>
            <div className="mt-5 rounded-xl border border-line bg-slate-50 p-4 text-sm">
              <div className="flex justify-between gap-3"><span className="text-muted">Invoice</span><strong>{emailTarget.public_id}</strong></div>
              <div className="mt-2 flex justify-between gap-3"><span className="text-muted">Customer</span><strong>{emailTarget.client_name || `Client #${emailTarget.client_id}`}</strong></div>
              <div className="mt-2 flex justify-between gap-3"><span className="text-muted">Outstanding</span><strong>{money(emailTarget.balance, emailTarget.currency)}</strong></div>
              <div className="mt-2 flex justify-between gap-3"><span className="text-muted">Recipient</span><strong>Customer account email</strong></div>
            </div>
            <Field label="Optional personal message" hint="This note will appear in the email. Avoid including sensitive information.">
              <textarea className="cs-input min-h-24 resize-y" maxLength={2000} value={emailNote} onChange={(event) => setEmailNote(event.target.value)} placeholder="Hello, your invoice is ready. Please review the payment instructions in your portal." />
            </Field>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button className="cs-btn-secondary" type="button" onClick={() => setEmailTarget(null)} disabled={sendInvoiceEmail.isPending}>Cancel</button>
              <button className="cs-btn-primary inline-flex items-center gap-2" type="button" disabled={sendInvoiceEmail.isPending} onClick={() => sendInvoiceEmail.mutate({ invoice: emailTarget, note: emailNote })}><Send size={15} />{sendInvoiceEmail.isPending ? "Sending…" : "Send Email"}</button>
            </div>
          </section>
        </div>
      )}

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
              <input className="cs-input" type="number" min={1} max={2_000_000_000} {...paymentForm.register("amount", { valueAsNumber: true })} />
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