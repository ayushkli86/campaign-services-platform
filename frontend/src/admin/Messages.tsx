import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText } from "../lib/format";
import type { Message, Project } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, Field, PageHeader } from "../components/ui";
import { useToast } from "../components/Toast";

const schema = z.object({ body: z.string().min(1, "Enter a message").max(10000), is_internal: z.boolean().default(false) });
type Values = z.infer<typeof schema>;

export default function AdminMessages() {
  const toast = useToast();
  const [requestId, setRequestId] = useState<number | "">("");
  const projects = useApiQuery<Project[]>(["admin", "projects"], "/admin/projects");
  const messages = useApiQuery<Message[]>(
    ["admin", "messages", requestId], "/admin/messages",
    requestId ? { request_id: requestId } : undefined, Boolean(requestId), true,
  );
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { body: "", is_internal: false } });
  const send = useApiMutation<Message, Values>(
    (values) => api.post("/admin/messages", { request_id: requestId, body: values.body, is_internal: values.is_internal }),
    {
      invalidate: [["admin", "messages", requestId]],
      onSuccess: () => { toast.push(form.getValues("is_internal") ? "Internal note recorded." : "Message sent to the client."); form.reset({ body: "", is_internal: false }); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader eyebrow="Operations center" title="Messages" description="Client-visible messages and staff-only internal notes." />
      <div className="cs-panel max-w-xl p-5 sm:p-6">
        <Field label="Project" hint="Internal notes marked below are never visible in client views.">
          <select className="cs-input" value={requestId} onChange={(event) => setRequestId(event.target.value ? Number(event.target.value) : "")}>
            <option value="">Choose a project</option>
            {projects.data?.map((project) => <option key={project.id} value={project.id}>{project.public_id} · {project.title}</option>)}
          </select>
        </Field>
      </div>
      {!requestId ? (
        <div className="cs-panel mt-5"><EmptyState title="Select a project" description="Messages for the selected project will appear here." /></div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
          <section className="cs-panel p-5 sm:p-6">
            <h2 className="font-display font-bold">Conversation</h2>
            <QueryPanel query={messages} empty={<EmptyState title="No messages yet" description="There are no messages for this project." />}>
              {(rows) => (
                <div className="mt-4 grid gap-3">
                  {rows.map((row) => (
                    <article key={row.id} className={`rounded border p-3 ${row.is_internal ? "border-amber-200 bg-amber-50" : "border-line"}`}>
                      <p className="text-xs text-muted">{row.sender?.name || "Unknown"} · {dateText(row.created_at)}</p>
                      {row.is_internal && <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Internal — client cannot see this</p>}
                      <p className="mt-1 whitespace-pre-wrap text-sm">{row.body}</p>
                    </article>
                  ))}
                </div>
              )}
            </QueryPanel>
          </section>
          <form className="cs-panel h-fit space-y-3 p-5" onSubmit={form.handleSubmit((values) => send.mutate(values))}>
            <h2 className="font-display font-bold">New message</h2>
            <textarea className="cs-input min-h-32" {...form.register("body")} />
            {form.formState.errors.body && <p className="text-xs text-danger">{form.formState.errors.body.message}</p>}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...form.register("is_internal")} /> Internal note (staff only)
            </label>
            <button className="cs-btn-primary" type="submit" disabled={send.isPending}>Send</button>
          </form>
        </div>
      )}
    </>
  );
}