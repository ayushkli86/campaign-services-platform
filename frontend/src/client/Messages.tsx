import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MessageSquare } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useApiMutation, useApiQuery } from "../lib/query";
import { dateText, label, relativeTime } from "../lib/format";
import type { Message, Project } from "../lib/types";
import { QueryPanel } from "../components/QueryPanel";
import { EmptyState, PageHeader, SectionCard, StatusBadge } from "../components/ui";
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
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema), defaultValues: { body: "" } });
  const send = useApiMutation<Message, Values>(
    (values) => api.post("/client/messages", { request_id: requestId, body: values.body }),
    {
      invalidate: [["client", "messages", requestId]],
      onSuccess: () => { toast.push("Message sent."); form.reset(); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  useEffect(() => {
    if (requestId === "" && projects.data && projects.data.length > 0) {
      setRequestId(projects.data[0].id);
    }
  }, [projects.data, requestId]);

  const selected = projects.data?.find((project) => project.id === requestId) ?? null;
  const visible = (messages.data ?? []).filter((row) => !row.is_internal);

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Messages"
        description="Conversation with the project team. Internal team notes are never shown here."
      />
      <div className="grid gap-5 xl:grid-cols-[0.8fr_1.6fr]">
        <SectionCard title="Projects" description="Choose a project" padded={false} className="h-fit">
          {projects.isPending ? (
            <p className="px-5 py-6 text-sm text-muted">Loading projects…</p>
          ) : (projects.data ?? []).length === 0 ? (
            <EmptyState title="No projects yet" description="Submit a request to start a conversation." />
          ) : (
            <ul className="max-h-[70vh] divide-y divide-line overflow-y-auto">
              {projects.data!.map((project) => {
                const active = project.id === requestId;
                return (
                  <li key={project.id}>
                    <button
                      type="button"
                      onClick={() => setRequestId(project.id)}
                      className={`w-full px-4 py-3 text-left transition-colors ${active ? "bg-brand-50" : "hover:bg-slate-50"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${active ? "text-brand-700" : "text-muted"}`}>{project.public_id}</span>
                        <StatusBadge value={project.status} />
                      </div>
                      <p className={`mt-1 truncate text-sm ${active ? "font-semibold text-ink" : "text-ink"}`}>{project.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{label(project.service_type)}</p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title={selected ? selected.title : "Conversation"}
          description={selected ? `${selected.public_id} · ${label(selected.service_type)}` : "Select a project to view messages"}
          actions={selected ? <StatusBadge value={selected.status} /> : undefined}
          padded={false}
          className="flex min-h-[28rem] flex-col"
        >
          <div className="flex-1 overflow-y-auto p-5">
            {!requestId ? (
              <EmptyState title="Select a project" description="Messages for the selected project will appear here." />
            ) : (
              <QueryPanel
                query={messages}
                empty={<EmptyState title="No messages yet" description="There are no client-visible messages for this project." />}
              >
                {() =>
                  visible.length === 0 ? (
                    <EmptyState title="No messages yet" description="There are no client-visible messages for this project." />
                  ) : (
                    <div className="grid gap-4">
                      {visible.map((row) => {
                        const mine = row.sender?.role === "client";
                        return (
                          <div key={row.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                            <div
                              className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm ${
                                mine ? "bg-brand-600 text-white" : "border border-line bg-slate-50 text-ink"
                              }`}
                            >
                              <p className={`text-[11px] ${mine ? "text-white/75" : "text-muted"}`}>
                                {row.sender?.name || "Team"} · <span title={dateText(row.created_at)}>{relativeTime(row.created_at)}</span>
                              </p>
                              <p className="mt-1 whitespace-pre-wrap leading-relaxed">{row.body}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                }
              </QueryPanel>
            )}
          </div>

          <form
            className="border-t border-line p-4"
            onSubmit={form.handleSubmit((values) => send.mutate(values))}
          >
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="sr-only" htmlFor="message-body">Message</label>
                <textarea
                  id="message-body"
                  className="cs-input min-h-20 resize-y"
                  placeholder={requestId ? "Write your message…" : "Select a project first"}
                  disabled={!requestId}
                  {...form.register("body")}
                />
                {form.formState.errors.body && (
                  <p className="mt-1 text-xs text-danger">{form.formState.errors.body.message}</p>
                )}
              </div>
              <button className="cs-btn-primary" type="submit" disabled={!requestId || send.isPending}>
                <MessageSquare size={15} />
                {send.isPending ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        </SectionCard>
      </div>
    </>
  );
}