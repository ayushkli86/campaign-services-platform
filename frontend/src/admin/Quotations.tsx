import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, money } from "../lib/format";
import type { Project, Quotation } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";

const schema = z.object({
  request_id: z.number().int().min(1, "Select a request"),
  items: z.array(z.object({
    description: z.string().trim().min(1, "Add a description").max(300),
    quantity: z.number().int().min(1).max(100000),
    unit_price: z.number().int().min(0).max(2_000_000_000),
  })).min(1, "Add at least one item").max(100),
  discount: z.number().int().min(0).max(2_000_000_000).default(0),
  tax: z.number().int().min(0).max(2_000_000_000).default(0),
  valid_until: z.string().default(""),
  notes: z.string().max(5000).default(""),
}).superRefine((values, context) => {
  const subtotal = values.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  if (values.discount > subtotal) {
    context.addIssue({ code: "custom", path: ["discount"], message: "Discount cannot exceed the subtotal" });
  }
  if (subtotal - values.discount + values.tax > 2_000_000_000) {
    context.addIssue({ code: "custom", path: ["tax"], message: "Quotation total exceeds the supported limit" });
  }
});
type Values = z.infer<typeof schema>;

export default function AdminQuotations() {
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const quotations = useApiQuery<Quotation[]>(["admin", "quotations"], "/admin/quotations");
  const projects = useApiQuery<Project[]>(["admin", "projects"], "/admin/projects");
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { request_id: 0, items: [{ description: "", quantity: 1, unit_price: 0 }], discount: 0, tax: 0, valid_until: "", notes: "" },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "items" });
  const create = useApiMutation<Quotation, Values>(
    (values) => api.post("/admin/quotations", { ...values, valid_until: values.valid_until || null }),
    {
      invalidate: [["admin", "quotations"], ["client", "quotations"], ["admin", "projects"]],
      onSuccess: () => { toast.push("Quotation issued to the client."); form.reset(); setShowForm(false); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Quotations"
        description="Itemised quotations sent to clients for approval."
        actions={<GradientButton className="h-10 rounded-xl px-4 text-sm" type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Close form" : "New quotation"}</GradientButton>}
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
            <Field label="Valid until" error={form.formState.errors.valid_until?.message}>
              <input className="cs-input" type="date" {...form.register("valid_until")} />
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
                  <Field label="Description" error={form.formState.errors.items?.[index]?.description?.message}>
                    <input className="cs-input" {...form.register(`items.${index}.description`)} />
                  </Field>
                  <Field label="Quantity" error={form.formState.errors.items?.[index]?.quantity?.message}>
                    <input className="cs-input" type="number" min={1} {...form.register(`items.${index}.quantity`, { valueAsNumber: true })} />
                  </Field>
                  <Field label="Unit price" error={form.formState.errors.items?.[index]?.unit_price?.message}>
                    <input className="cs-input" type="number" min={0} {...form.register(`items.${index}.unit_price`, { valueAsNumber: true })} />
                  </Field>
                  <button className="cs-btn-secondary self-end" type="button" onClick={() => remove(index)} disabled={fields.length === 1}>Remove</button>
                </div>
              ))}
            </div>
            {form.formState.errors.items?.message && <p className="mt-2 text-xs text-danger">{form.formState.errors.items.message}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Discount" error={form.formState.errors.discount?.message}><input className="cs-input" type="number" min={0} {...form.register("discount", { valueAsNumber: true })} /></Field>
            <Field label="Tax" error={form.formState.errors.tax?.message}><input className="cs-input" type="number" min={0} {...form.register("tax", { valueAsNumber: true })} /></Field>
          </div>
          <Field label="Notes" error={form.formState.errors.notes?.message}><textarea className="cs-input min-h-20" {...form.register("notes")} /></Field>
          <GradientButton className="h-10 rounded-xl px-4 text-sm" type="submit" disabled={create.isPending}>Issue quotation</GradientButton>
        </form>
      )}
      <div className="cs-panel">
        <QueryPanel query={quotations} empty={<EmptyState title="No quotations yet" description="Issued quotations will appear here." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              mobileTitleKey="id"
              mobileTitle={(row) => <div className="min-w-0"><p className="font-semibold text-ink">{row.public_id}</p><p className="mt-1 break-words text-xs font-normal text-muted">{row.client_name || `Client #${row.client_id}`}</p></div>}
              columns={[
                { key: "id", header: "Quotation", cell: (row) => <span className="font-semibold">{row.public_id}</span> },
                { key: "request", header: "Request", hideBelow: "md", cell: (row) => `#${row.request_id}` },
                { key: "client", header: "Client", cell: (row) => row.client_name || `Client #${row.client_id}` },
                { key: "total", header: "Total", cell: (row) => money(row.total, row.currency) },
                { key: "valid", header: "Valid until", hideBelow: "lg", cell: (row) => dateText(row.valid_until) },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.status} /> },
                { key: "created", header: "Created", hideBelow: "lg", cell: (row) => dateText(row.created_at) },
              ]}
            />
          )}
        </QueryPanel>
      </div>
      <p className="mt-4 text-xs text-muted">Accepted: {label("accepted")} quotations move the related request to working status.</p>
    </>
  );
}