import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText } from "../lib/format";
import type { Announcement } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { DataTable, EmptyState, Field, PageHeader, StatusBadge } from "../components/ui";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";

const schema = z.object({
  title: z.string().min(2).max(200),
  body: z.string().max(20000).default(""),
  is_published: z.boolean().default(false),
  published_at: z.string().default(""),
});
type Values = z.infer<typeof schema>;

export default function AdminAnnouncements() {
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const items = useApiQuery<Announcement[]>(["admin", "announcements"], "/admin/announcements");
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { title: "", body: "", is_published: false, published_at: "" },
  });
  const save = useApiMutation<Announcement, Values>(
    (values) => {
      const payload = { ...values, published_at: values.published_at || null };
      return editing ? api.patch(`/admin/announcements/${editing}`, payload) : api.post("/admin/announcements", payload);
    },
    {
      invalidate: [["admin", "announcements"], ["public", "announcements"]],
      onSuccess: () => { toast.push(editing ? "Announcement updated." : "Announcement created."); form.reset(); setEditing(null); setShowForm(false); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations center"
        title="Announcements"
        description="Published announcements appear on the public website."
        actions={<GradientButton className="h-10 rounded-xl px-4 text-sm" type="button" onClick={() => { setEditing(null); form.reset(); setShowForm((v) => !v); }}>{showForm ? "Close form" : "Add announcement"}</GradientButton>}
      />
      {showForm && (
        <form className="cs-panel mb-5 space-y-5 p-5 sm:p-6" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
          <Field label="Title" error={form.formState.errors.title?.message}><input className="cs-input" {...form.register("title")} /></Field>
          <Field label="Body" error={form.formState.errors.body?.message}><textarea className="cs-input min-h-32" {...form.register("body")} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Published at (optional)"><input className="cs-input" type="datetime-local" {...form.register("published_at")} /></Field>
            <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" {...form.register("is_published")} /> Published</label>
          </div>
          <GradientButton className="h-10 rounded-xl px-4 text-sm" type="submit" disabled={save.isPending}>{editing ? "Update announcement" : "Create announcement"}</GradientButton>
        </form>
      )}
      <div className="cs-panel">
        <QueryPanel query={items} empty={<EmptyState title="No announcements" description="Create an announcement to publish an update." />}>
          {(rows) => (
            <DataTable
              rows={rows}
              rowKey={(row) => row.id}
              columns={[
                { key: "title", header: "Title", cell: (row) => <span className="font-semibold">{row.title}</span> },
                { key: "status", header: "Status", cell: (row) => <StatusBadge value={row.is_published ? "published" : "draft"} /> },
                { key: "published", header: "Published at", cell: (row) => dateText(row.published_at) },
                { key: "created", header: "Created", cell: (row) => dateText(row.created_at) },
                {
                  key: "edit",
                  header: "Action",
                  cell: (row) => (
                    <button className="cs-btn-ghost" type="button" onClick={() => {
                      setEditing(row.id);
                      form.reset({ title: row.title, body: row.body, is_published: row.is_published, published_at: row.published_at ? String(row.published_at).slice(0, 16) : "" });
                      setShowForm(true);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}>Edit</button>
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