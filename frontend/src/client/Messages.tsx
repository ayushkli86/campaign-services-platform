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

const schema = z.object({ body: z.string().min(1, "Enter a message").max(5000) });
type Values = z.infer<typeof schema>;

export default function ClientMessages() {
  const toast = useToast();
  const projects = useApiQuery<Project[]>(["client", "projects"], "/client/projects");
  const [requestId, setRequestId] = useState<number | "">("");
  const messages = useApiQuery<Message[]>(
    ["client", "messages", requestId],
    "/client/messages",
    requestId ? { request_id: requestId } : undefined,
    Boolean(requestId),
    true,
  );
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { body: "" } });
  const send = useApiMutation<Message, Values>(
    (values) => api.post("/client/messages", { request_id: requestId, body: values.body }),
    {
      invalidate: [["client", "messages", requestId]],
      onSuccess: () => { toast.push("Message sent."); form.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader eyebrow="Client portal" title="Messages" description="Conversation with the project team. Internal team notes are never shown here." />
      <div className="cs-panel max-w-xl p-5">
        <Field label="Project" hint="Select a project to view or send messages.">
          <select className="cs-input" value={requestId} onChange={(event) => setRequestId(event.target.value ? Number(event.target.value) : "")}>
            <option value="">Choose a project</option>
            {projects.data?.map((project) => (
              <option key={project.id} value={project.id}>{project.public_id} · {project.title}</option>
            ))}
          </select>
        </Field>
      </div>
      {!requestId ? (
        <div className="cs-panel mt-5"><EmptyState title="Select a project" description="Messages for the selected project will appear here." /></div>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
          <section className="cs-panel">
            <div className="border-b border-line px-5 py-4"><h2 className="font-display font-bold">Conversation</h2></div>
            <div className="p-5">
              <QueryPanel query={messages} empty={<EmptyState title="No messages yet" description="There are no client-visible messages for this project." />}>
                {(rows) => {
                  const visible = rows.filter((row) => !row.is_internal);
                  if (visible.length === 0) return <EmptyState title="No messages yet" description="There are no client-visible messages for this project." />;
                  return (
                    <div className="grid gap-3">
                      {visible.map((row) => (
                        <article key={row.id} className="rounded border border-line p-3">
                          <p className="text-xs text-muted">{row.sender?.name || "Team"} · {dateText(row.created_at)}</p>
                          <p className="mt-1 whitespace-pre-wrap text-sm">{row.body}</p>
                        </article>
                      ))}
                    </div>
                  );
                }}
              </QueryPanel>
            </div>
          </section>
          <form className="cs-panel h-fit space-y-3 p-5" onSubmit={form.handleSubmit((values) => send.mutate(values))}>
            <h2 className="font-display font-bold">New message</h2>
            <textarea className="cs-input min-h-32" placeholder="Write your message" {...form.register("body")} />
            {form.formState.errors.body && <p className="text-xs text-danger">{form.formState.errors.body.message}</p>}
            <button className="cs-btn-primary" type="submit" disabled={send.isPending}>Send</button>
          </form>
        </div>
      )}
    </>
  );
}
