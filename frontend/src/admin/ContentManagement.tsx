import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import type { ServiceCategory } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";

const schema = z.object({
  type: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  description: z.string().max(5000).default(""),
  is_active: z.boolean().default(true),
  sort_order: z.number().int().min(0).default(0),
});
type Values = z.infer<typeof schema>;

export default function ContentManagement() {
  const toast = useToast();
  const [editing, setEditing] = useState<number | null>(null);
  const categories = useApiQuery<ServiceCategory[]>(["admin", "categories"], "/admin/categories");
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { type: "", name: "", description: "", is_active: true, sort_order: 0 },
  });
  const save = useApiMutation<ServiceCategory, Values>(
    (values) => editing ? api.patch(`/admin/categories/${editing}`, values) : api.post("/admin/categories", values),
    {
      invalidate: [["admin", "categories"], ["public", "services"]],
      onSuccess: () => { toast.push(editing ? "Category updated." : "Category created."); form.reset(); setEditing(null); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader eyebrow="Operations center" title="Content management" description="Manage the service categories displayed in the public catalogue." />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(280px,0.82fr)_minmax(0,1.35fr)]">
        <section className="cs-panel p-5 sm:p-6" aria-labelledby="category-form-heading">
          <div className="mb-5">
            <p className="cs-eyebrow">Catalogue setup</p>
            <h2 id="category-form-heading" className="mt-1 font-display text-lg font-bold">{editing ? "Edit category" : "Add a category"}</h2>
            <p className="mt-1 text-sm text-muted">Set the category name, public description and display order.</p>
          </div>
          <form className="grid gap-5 sm:grid-cols-2" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
        <Field label="Type" error={form.formState.errors.type?.message}><input className="cs-input" {...form.register("type")} /></Field>
        <Field label="Name" error={form.formState.errors.name?.message}><input className="cs-input" {...form.register("name")} /></Field>
        <Field label="Description" error={form.formState.errors.description?.message}><textarea className="cs-input min-h-20" {...form.register("description")} /></Field>
        <Field label="Sort order" error={form.formState.errors.sort_order?.message}><input className="cs-input" type="number" min={0} {...form.register("sort_order", { valueAsNumber: true })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...form.register("is_active")} /> Active</label>
        <div className="flex items-end gap-2">
          <button className="cs-btn-primary" type="submit" disabled={save.isPending}>{editing ? "Update category" : "Add category"}</button>
          {editing && <button className="cs-btn-secondary" type="button" onClick={() => { setEditing(null); form.reset(); }}>Cancel edit</button>}
            </div>
          </form>
        </section>
        <section className="cs-panel min-w-0 overflow-hidden" aria-labelledby="category-list-heading">
          <div className="border-b border-line p-5 sm:p-6">
            <p className="cs-eyebrow">Public catalogue</p>
            <h2 id="category-list-heading" className="mt-1 font-display text-lg font-bold">Service categories</h2>
            <p className="mt-1 text-sm text-muted">Review active categories and adjust their display details.</p>
          </div>
          <QueryPanel query={categories} empty={<EmptyState title="No categories" description="Service categories will appear here." />}>
            {(rows) => (
              <>
                <div className="grid grid-cols-2 gap-3 border-b border-line p-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-muted">Total categories</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{rows.length}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 p-3">
                    <p className="text-xs text-emerald-800">Active</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">{rows.filter((row) => row.is_active).length}</p>
                  </div>
                  <div className="col-span-2 rounded-xl bg-slate-50 p-3 sm:col-span-1">
                    <p className="text-xs text-muted">Inactive</p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{rows.filter((row) => !row.is_active).length}</p>
                  </div>
                </div>
                <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "name", header: "Name", cell: (row) => <span className="font-semibold">{row.name}</span> },
                { key: "type", header: "Type", cell: (row) => row.type },
                { key: "description", header: "Description", cell: (row) => row.description || "—" },
                { key: "order", header: "Order", cell: (row) => row.sort_order },
                { key: "active", header: "Status", cell: (row) => <StatusBadge value={row.is_active ? "active" : "inactive"} /> },
                { key: "edit", header: "Action", cell: (row) => <button className="cs-btn-ghost" type="button" onClick={() => { setEditing(row.id); form.reset({ type: row.type, name: row.name, description: row.description, is_active: row.is_active, sort_order: row.sort_order }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button> },
              ]}
                />
              </>
            )}
          </QueryPanel>
        </section>
      </div>
    </>
  );
}