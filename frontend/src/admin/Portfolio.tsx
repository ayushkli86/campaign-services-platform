import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label } from "../lib/format";
import type { PortfolioItem } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";

const schema = z.object({
  slug: z.string().min(2, "Add a URL slug").max(120),
  title: z.string().min(2).max(200),
  service_type: z.string().min(2).max(40).default("custom"),
  summary: z.string().max(5000).default(""),
  body: z.string().max(50000).default(""),
  cover_path: z.string().max(500).default(""),
  is_published: z.boolean().default(false),
});
type Values = z.infer<typeof schema>;

export default function AdminPortfolio() {
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const items = useApiQuery<PortfolioItem[]>(["admin", "portfolio"], "/admin/portfolio");
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { slug: "", title: "", service_type: "custom", summary: "", body: "", cover_path: "", is_published: false },
  });
  const save = useApiMutation<PortfolioItem, Values>(
    (values) => editing ? api.patch(`/admin/portfolio/${editing}`, values) : api.post("/admin/portfolio", values),
    {
      invalidate: [["admin", "portfolio"], ["public", "portfolio"]],
      onSuccess: () => { toast.push(editing ? "Portfolio item updated." : "Portfolio item created."); form.reset(); setEditing(null); setShowForm(false); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Portfolio"
        description="Only published items appear on the public website."
        actions={<GradientButton className="h-10 rounded-xl px-4 text-sm" type="button" onClick={() => { setEditing(null); form.reset(); setShowForm((v) => !v); }}>{showForm ? "Close form" : "Add item"}</GradientButton>}
      />
      {showForm && (
        <form className="cs-panel mb-5 grid gap-5 p-5 sm:grid-cols-2 sm:p-6" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
          <Field label="Title" error={form.formState.errors.title?.message}><input className="cs-input" {...form.register("title")} /></Field>
          <Field label="Slug" error={form.formState.errors.slug?.message}><input className="cs-input" {...form.register("slug")} /></Field>
          <Field label="Service type" error={form.formState.errors.service_type?.message}>
            <select className="cs-input" {...form.register("service_type")}>
              {["bulk_sms", "video_editing", "social_media", "advertising", "photo_editing", "graphic_design", "custom"].map((type) => <option key={type} value={type}>{label(type)}</option>)}
            </select>
          </Field>
          <Field label="Cover path" error={form.formState.errors.cover_path?.message}><input className="cs-input" {...form.register("cover_path")} /></Field>
          <div className="sm:col-span-2">
            <Field label="Summary" error={form.formState.errors.summary?.message}><textarea className="cs-input min-h-20" {...form.register("summary")} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Body" error={form.formState.errors.body?.message}><textarea className="cs-input min-h-32" {...form.register("body")} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...form.register("is_published")} /> Published</label>
          <GradientButton className="h-10 rounded-xl px-4 text-sm sm:col-span-2" type="submit" disabled={save.isPending}>{editing ? "Update item" : "Create item"}</GradientButton>
        </form>
      )}
      <div className="cs-panel">
        <QueryPanel query={items} empty={<EmptyState title="No portfolio items" description="Add an item to start building the public portfolio." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "title", header: "Title", cell: (row) => <span className="font-semibold">{row.title}</span> },
                { key: "slug", header: "Slug", cell: (row) => row.slug },
                { key: "service", header: "Service", cell: (row) => label(row.service_type) },
                { key: "published", header: "Status", cell: (row) => <StatusBadge value={row.is_published ? "published" : "draft"} /> },
                { key: "created", header: "Created", cell: (row) => dateText(row.created_at) },
                {
                  key: "edit",
                  header: "Action",
                  cell: (row) => (
                    <button
                      className="cs-btn-ghost"
                      type="button"
                      onClick={() => {
                        setEditing(row.id);
                        form.reset({ slug: row.slug, title: row.title, service_type: row.service_type, summary: row.summary, body: row.body, cover_path: row.cover_path, is_published: row.is_published });
                        setShowForm(true);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Edit
                    </button>
                  ),
                },
              ]}
            />
          )}
        </QueryPanel>
      </div>
    </>
  );
}